// Prueba el flow en un n8n de verdad, que es lo que correr_flujo.js solo imita: importar y publicar, los webhooks, el sandbox de los nodos,
// los archivos y los comandos. Usa una copia del proyecto, otra carpeta de datos y otro puerto: no toca el n8n de esta PC ni su CV.
// Claude es un servidor local que contesta la respuesta de ejemplo. Los resultados se comparan con pruebas/esperado, igual que probar_flujos.js.
// Tarda un par de minutos y necesita n8n instalado: por eso no entra en "npm run check". En el CI corre siempre (ver ci.yml).
// Uso: node pruebas/n8n_real.js   (solo Windows)
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');
const { execFile, execFileSync, spawn } = require('child_process');
const { promisify } = require('util');
const { crearProyecto, textoFijo, comoReferencia, OFERTA, URL_OFERTA, ANA, RAIZ, WINDOWS } = require('./correr_flujo.js');
const { ver, iguales, referencia, fin } = require('./comprobar.js');
const { armarPagina } = require('../scripts/idiomas.js');

const EJEMPLO = fs.readFileSync(path.join(__dirname, 'respuesta_claude_ejemplo.json'), 'utf8');
const esperar = ms => new Promise(r => setTimeout(r, ms));

const puertoLibre = () =>
  new Promise(resolve => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = /** @type {import('net').AddressInfo} */ (s.address());
      s.close(() => resolve(port));
    });
  });

// Las variables de n8n salen de iniciar_n8n.bat: se prueba con la configuración que usa el programa
function variablesDe(dir) {
  const bat = fs.readFileSync(path.join(RAIZ, 'iniciar_n8n.bat'), 'utf8');
  return Object.fromEntries(
    [...bat.matchAll(/^set "((?:N8N_|NODES_|GENERIC_|EXECUTIONS_)\w+)=(.*)"/gm)].map(m => [m[1], m[2].replace('%PROJ%', dir)]),
  );
}

async function main() {
  const pedidos = [];
  const claude = http.createServer((q, r) => {
    let cuerpo = '';
    q.on('data', d => (cuerpo += d));
    q.on('end', () => {
      pedidos.push({ clave: q.headers['x-api-key'], cuerpo: JSON.parse(cuerpo) });
      r.writeHead(200, { 'Content-Type': 'application/json' }).end(EJEMPLO);
    });
  });
  await new Promise(r => claude.listen(0, '127.0.0.1', () => r(null)));
  const puertoClaude = /** @type {import('net').AddressInfo} */ (claude.address()).port;

  const p = crearProyecto({ urlApi: `http://127.0.0.1:${puertoClaude}/v1/messages` });
  const [puerto, puertoRunners] = [await puertoLibre(), await puertoLibre()];
  const programa = path.join(execFileSync('npm root -g', { shell: true, encoding: 'utf8' }).trim(), 'n8n', 'bin', 'n8n');
  if (!fs.existsSync(programa)) throw new Error('Falta n8n: instalalo con instalar.ps1');
  const env = {
    ...process.env,
    ...variablesDe(p.dir),
    N8N_USER_FOLDER: path.dirname(p.dir),
    N8N_PORT: String(puerto),
    N8N_RUNNERS_BROKER_PORT: String(puertoRunners),
    N8N_SSRF_ALLOWED_IP_RANGES: '127.0.0.1/32', // el Claude de esta prueba está en esta misma PC
    CV_CLAUDE_BIN: p.ruta('pruebas', 'claude_falso', 'claude.cmd'),
  };
  const n8n = (...args) => promisify(execFile)(process.execPath, [programa, ...args], { env, cwd: p.dir, windowsHide: true });

  let salida = '';
  let servidor;
  try {
    console.log(`n8n ${require(path.join(programa, '..', '..', 'package.json')).version}`);
    // Sin la credencial, publicar falla: el flow la nombra
    p.escribir(
      'credencial.json',
      JSON.stringify([
        { id: 'anthropicHeaderAuth', name: 'Anthropic API', type: 'httpHeaderAuth', data: { name: 'x-api-key', value: 'de-mentira' } },
      ]),
    );
    await n8n('import:credentials', `--input=${p.ruta('credencial.json')}`);
    await n8n('import:workflow', `--input=${p.ruta('workflow_cv_ats.json')}`);
    await n8n('publish:workflow', '--id=cvAtsWorkflow001');

    servidor = spawn(process.execPath, [programa, 'start'], { env, cwd: p.dir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const x of [servidor.stdout, servidor.stderr]) x.on('data', d => (salida += d));
    const base = `http://localhost:${puerto}/webhook/`;
    const limite = Date.now() + 120000;
    while (
      !(await fetch(`${base}cv`).then(
        r => r.ok,
        () => false,
      ))
    ) {
      if (servidor.exitCode !== null || Date.now() > limite) throw new Error(`n8n no arrancó:\n${salida.slice(-3000)}`);
      await esperar(500);
    }
    await pruebas(p, base, pedidos);
    await revisarBase(path.join(path.dirname(p.dir), '.n8n', 'database.sqlite'));
  } catch (e) {
    ver('la prueba terminó', false, /** @type {Error} */ (e).stack);
  } finally {
    if (servidor && servidor.exitCode === null) {
      const cerro = new Promise(r => servidor.once('exit', r));
      servidor.kill();
      await cerro;
    }
    claude.close();
    p.borrar();
  }
  fin();
}

// n8n anota cada corrida mientras anda. Si no hay que guardarla, la marca como borrada y la saca de la base en la limpieza siguiente.
// Contesta el pedido antes de cerrar la corrida: por eso a la última se le da un momento
async function revisarBase(archivo) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(archivo, { readOnly: true });
  const contar = () =>
    /** @type {any} */ (db.prepare('select count(*) total, sum(deletedAt is null) guardadas from execution_entity').get());
  const limite = Date.now() + 15000;
  while (contar().guardadas && Date.now() < limite) await esperar(250);
  const { total, guardadas } = contar();
  const estados = db.prepare('select status from execution_entity where deletedAt is null').all();
  db.close();
  ver(
    'ninguna corrida queda guardada en la base de n8n',
    total > 0 && guardadas === 0,
    `${guardadas} de ${total}: ${JSON.stringify(estados)}`,
  );
}

async function pruebas(p, base, pedidos) {
  const pedir = async (metodo, camino, /** @type {any} */ opciones = {}) => {
    const { campos = {}, archivos = {}, query = { t: p.clave } } = opciones;
    const cuerpo = new FormData();
    for (const [k, v] of Object.entries(campos)) cuerpo.append(k, v);
    for (const [k, a] of Object.entries(archivos)) cuerpo.append(k, new Blob([a.texto], { type: a.tipo }), a.fileName);
    const r = await fetch(`${base}${camino}?${new URLSearchParams(query)}`, metodo === 'GET' ? {} : { method: metodo, body: cuerpo });
    const datos = Buffer.from(await r.arrayBuffer());
    let json = /** @type {any} */ (null);
    try {
      json = JSON.parse(datos.toString('utf8'));
    } catch {
      /* la página y las descargas no son JSON */
    }
    return { estado: r.status, encabezados: r.headers, datos, json };
  };
  const fijo = x => textoFijo(p.dir, x);
  const comparar = (flujo, r, archivos) => {
    referencia(`${flujo}/respuesta.json`, fijo(comoReferencia(r.json)));
    for (const a of archivos) referencia(`${flujo}/${a}`, fijo(p.leer('salidas', r.json.carpeta, a)));
  };
  const oferta = { fileName: 'oferta.html', tipo: 'text/html', texto: OFERTA };

  // Lo que no escribe en salidas\ va junto
  const [pagina, sinClave, maestro, deteccion, postulaciones] = await Promise.all([
    pedir('GET', 'cv'),
    pedir('GET', 'cv/maestro', { query: {} }),
    pedir('GET', 'cv/maestro'),
    pedir('POST', 'cv/procesar', { campos: { modo: 'detectar', url: URL_OFERTA }, archivos: { oferta } }),
    pedir('GET', 'cv/postulaciones'),
  ]);
  // El orden de los idiomas depende del disco
  const sinIdiomas = t => t.replace(/^const CATALOGOS = .*$/m, '');
  iguales(
    'página: la misma que arma scripts/pagina.js',
    sinIdiomas(pagina.datos.toString('utf8')) === sinIdiomas(armarPagina({ token: p.clave })),
    true,
  );
  iguales('sin la clave local no entra', [sinClave.estado, sinClave.json.ok], [500, false]);
  iguales('leer el CV maestro', maestro.json, { ok: true, existe: true, ejemplo: false, md: ANA });
  referencia('detectar/respuesta.json', fijo(deteccion.json));
  iguales('postulaciones: todavía ninguna', [postulaciones.json.ok, postulaciones.json.postulaciones], [true, []]);

  // Estos van de a uno: el nombre de la carpeta lleva la hora con segundos
  const convertido = await pedir('POST', 'cv/procesar', { campos: { modo: 'convertir' } });
  comparar('convertir', convertido, ['informe.md', 'cv.json', 'Ana_Prueba_CV.md', 'Ana_Prueba_CV.txt', 'Ana_Prueba_CV.tex']);

  const cv = 'Ana_Prueba_CV_Empresa_Inventada_S_A';
  const campos = { modo: 'adaptar', url: URL_OFERTA, notas: 'Destacar los tests', motor: 'api' };
  const adaptado = await pedir('POST', 'cv/procesar', { campos, archivos: { oferta } });
  comparar('adaptar', adaptado, ['informe.md', 'cv.json', `${cv}.md`, `${cv}.txt`, `${cv}.tex`, 'postulacion.json', 'aviso.txt']);
  iguales(
    'adaptar: un pedido a Claude, con la clave de la credencial',
    pedidos.map(x => x.clave),
    ['de-mentira'],
  );
  referencia('adaptar/pedido_opciones.json', { ...pedidos[0].cuerpo, system: undefined, messages: undefined });

  const conCc = await pedir('POST', 'cv/procesar', { campos: { ...campos, motor: 'claude_code' }, archivos: { oferta } });
  iguales('Claude Code: el mismo CV que con la API', conCc.json.md, adaptado.json.md);

  const md = adaptado.json.md.replace(
    'Tests unitarios con NUnit para servicios de backend.',
    'Tests unitarios con NUnit, corregido a mano.',
  );
  const { carpeta } = adaptado.json;
  const corregido = await pedir('POST', 'cv/procesar', {
    campos: { modo: 'regenerar', carpeta, base: cv, idioma: 'es' },
    archivos: { cv: { fileName: 'cv.md', tipo: 'text/markdown', texto: md } },
  });
  iguales(
    'corregir: misma carpeta, con el cambio',
    [md !== adaptado.json.md, corregido.json.carpeta, corregido.json.md],
    [true, carpeta, md],
  );

  const importado = await pedir('POST', 'cv/importar', {
    archivos: { archivo: { fileName: 'Currículum de Ana.md', tipo: 'text/markdown', texto: ANA } },
  });
  iguales('importar: vuelve con su nombre', [importado.json.ok, importado.json.nombre], [true, 'Currículum de Ana.md']);

  const pdf = await pedir('GET', 'cv/archivo', { query: { t: p.clave, carpeta, nombre: `${cv}.pdf` } });
  iguales('descargar: el PDF entero', pdf.datos.equals(fs.readFileSync(p.ruta('salidas', carpeta, `${cv}.pdf`))), true);
  const ausente = await pedir('GET', 'cv/archivo', { query: { t: p.clave, carpeta, nombre: 'otro.pdf' } });
  iguales(
    'un error vuelve con el paso y el motivo',
    [ausente.estado, ausente.json],
    [500, { ok: false, paso: 'Leer archivo', message: 'No file(s) found' }],
  );

  const nuevo = ANA.replace('ANA PRUEBA', 'ANA NUEVA');
  const guardado = await pedir('POST', 'cv/maestro', { campos: { md: nuevo } });
  iguales(
    'guardar el CV: queda el nuevo y un respaldo',
    [guardado.json.ok, p.leer('cv_maestro.md'), p.leer(guardado.json.respaldo)],
    [true, nuevo, ANA],
  );
}

if (WINDOWS) main();
else console.log('Se saltea: el flow es solo de Windows');
