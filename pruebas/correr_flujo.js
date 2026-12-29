// Recorre un flujo entero sin n8n: arma el workflow con assemble.py y sigue sus conexiones nodo por nodo, desde el webhook hasta la respuesta.
// Los nodos Code, las condiciones, los archivos y los comandos corren de verdad. Lo único simulado es la llamada a la API de Claude.
// Trabaja en una copia temporal del proyecto con un CV inventado: no toca salidas\, cv_maestro.md ni la clave local de nadie.
// Imita a n8n, no lo reemplaza: lo que dependa de n8n en sí se prueba con un n8n aparte (.claude\rules\flow.md).
// Uso: const p = crearProyecto(); const r = await p.pedir('POST', 'cv/procesar', { campos: { modo: 'convertir' } }); p.borrar();
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, exec } = require('child_process');

const RAIZ = path.join(__dirname, '..');
const WINDOWS = process.platform === 'win32';
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function python() {
  const archivo = path.join(RAIZ, 'python_path.txt');
  if (fs.existsSync(archivo)) return fs.readFileSync(archivo, 'utf8').trim().replace(/^"|"$/g, '');
  return WINDOWS ? 'python' : 'python3';
}

const JUANA = fs.readFileSync(path.join(RAIZ, 'cv_ejemplo.md'), 'utf8').replace(/\r\n/g, '\n');
// El programa frena si el CV maestro es el de Juana tal cual viene
const ANA = JUANA.replace('JUANA EJEMPLO PÉREZ', 'ANA PRUEBA');

// La oferta de los flujos de punta a punta
const OFERTA = `<html lang="es"><head><title>Desarrollador/a Backend .NET Jr. - Empresa Inventada</title>
<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'JobPosting',
  title: 'Desarrollador/a Backend .NET Jr.',
  employmentType: 'FULL_TIME',
  hiringOrganization: { '@type': 'Organization', name: 'Empresa Inventada S.A.' },
  jobLocation: { '@type': 'Place', address: { addressLocality: 'Buenos Aires', addressCountry: 'AR' } },
  description:
    '<p>Hacemos software de turnos para clínicas. Buscamos una persona con ganas de crecer en backend, que ya haya trabajado en un equipo de desarrollo.</p>' +
    '<ul><li>Desarrollar y mantener APIs REST con C# y ASP.NET Core.</li><li>Escribir consultas y procedimientos almacenados en SQL Server.</li>' +
    '<li>Escribir pruebas unitarias y participar en las revisiones de código.</li><li>Trabajar con Scrum en un equipo de seis personas.</li></ul>' +
    '<p>Pedimos C#, .NET, SQL Server, Git e inglés intermedio. Suma si conocés Docker, Azure, Angular o CI/CD con GitHub Actions.</p>' +
    '<p>Modalidad híbrida en Buenos Aires, de lunes a viernes. Ofrecemos capacitación, cobertura médica y un plan de carrera para quien recién empieza.</p>' +
    '<p>El proceso tiene una charla con el equipo, un ejercicio corto y una entrevista final. Contestamos todas las postulaciones.</p>',
})}</script></head><body><h1>Desarrollador/a Backend .NET Jr.</h1><a href="https://jobs.lever.co/inventada/1/apply">Postularme</a></body></html>`;
const URL_OFERTA = 'https://jobs.lever.co/inventada/1';

// Para comparar con pruebas/esperado: saca lo que cambia en cada corrida, que es la carpeta temporal, la fecha y la hora
function textoFijo(carpeta, x) {
  const texto = typeof x === 'string' ? x : JSON.stringify(x, null, 2) + '\n';
  const barras = carpeta.replace(/\//g, '\\');
  return [barras.replace(/\\/g, '\\\\'), barras, carpeta.replace(/\\/g, '/')]
    .reduce((t, dir) => t.split(dir).join('<PROYECTO>'), texto)
    .replace(/\d{4}-\d{2}-\d{2}([_ ])\d{6}/g, '<FECHA>$1<HORA>')
    .replace(/\d{4}-\d{2}-\d{2}/g, '<FECHA>');
}
// md e informe ya se comparan aparte, como archivos
const comoReferencia = respuesta => ({ ...respuesta, md: undefined, informe: undefined });

// urlApi: a dónde manda el flow los pedidos a Claude. Solo hace falta con un n8n de verdad (n8n_real.js)
function crearProyecto({ maestro = ANA, urlApi = '' } = {}) {
  // Con un espacio en el nombre, como puede tener la carpeta de cualquiera
  const dir = path.join(fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'cv flujo '))), 'proyecto');
  fs.mkdirSync(dir);
  for (const x of ['fuente_workflow', 'scripts', 'idiomas', 'web', 'render.bat', 'importar.bat', 'cv_ejemplo.md'])
    fs.cpSync(path.join(RAIZ, x), path.join(dir, x), { recursive: true });
  // El Claude Code falso busca la respuesta en la carpeta de al lado. respuesta_claude_local.json no se copia: puede ser de un CV real
  for (const x of ['claude_falso/claude', 'claude_falso/claude.cmd', 'claude_falso/claude_falso.js', 'respuesta_claude_ejemplo.json'])
    fs.cpSync(path.join(__dirname, x), path.join(dir, 'pruebas', x));
  fs.mkdirSync(path.join(dir, 'salidas'));
  fs.writeFileSync(path.join(dir, 'python_path.txt'), `"${python()}"`);
  if (maestro !== null) fs.writeFileSync(path.join(dir, 'cv_maestro.md'), maestro);
  const modulos = path.join(dir, 'node_modules');
  fs.symlinkSync(path.join(RAIZ, 'node_modules'), modulos, 'junction');

  const archivoFlow = path.join(dir, 'workflow_cv_ats.json');
  execFileSync(python(), [path.join(dir, 'fuente_workflow', 'assemble.py'), archivoFlow, ...(urlApi ? [urlApi] : [])], { stdio: 'pipe' });
  const flow = JSON.parse(fs.readFileSync(archivoFlow, 'utf8'));
  const clave = fs.readFileSync(path.join(dir, 'token_local.txt'), 'utf8').trim();

  return {
    dir,
    flow,
    clave,
    ruta: (...x) => path.join(dir, ...x),
    leer: (...x) => fs.readFileSync(path.join(dir, ...x), 'utf8'),
    escribir: (nombre, texto) => fs.writeFileSync(path.join(dir, nombre), texto),
    pedir: (metodo, camino, opciones) => pedir({ dir, flow, clave }, metodo, camino, opciones),
    borrar() {
      fs.unlinkSync(modulos); // primero el enlace: que el borrado no llegue nunca al node_modules de verdad
      fs.rmSync(path.dirname(dir), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

// Valor de un parámetro de n8n: si empieza con "=", lo que está entre {{ }} es JavaScript
function evaluar(valor, ambito) {
  if (typeof valor !== 'string' || !valor.startsWith('=')) return valor;
  const calcular = codigo => new Function(...Object.keys(ambito), `return (${codigo});`)(...Object.values(ambito));
  const entero = valor.match(/^=\{\{((?:(?!\}\}).)*)\}\}$/s);
  if (entero) return calcular(entero[1]);
  return valor.slice(1).replace(/\{\{(.*?)\}\}/gs, (_, codigo) => String(calcular(codigo)));
}

// Un archivo por ítem, como el nodo Read/Write Files
function leerArchivos(selector) {
  const comodin = /[*{?]/.test(selector);
  const rutas = comodin ? fs.globSync(selector) : fs.existsSync(selector) ? [selector] : [];
  if (!rutas.length) throw new Error('No file(s) found');
  return rutas.map(r => ({
    json: { fileName: path.basename(r) },
    binary: { data: { fileName: path.basename(r), datos: fs.readFileSync(r) } },
  }));
}

// Por donde salen los ítems: [salida normal, salida de error]
const CORREDORES = {
  async code({ nodo, items, ambito, internet }) {
    const helpers = {
      getBinaryDataBuffer: async (i, clave) => items[i].binary[clave].datos,
      prepareBinaryData: async (datos, fileName, mimeType) => ({ fileName, mimeType, datos }),
      httpRequest: async pedido => {
        if (!internet) throw new Error('sin internet en las pruebas');
        return internet(pedido);
      },
    };
    const $input = { first: () => items[0], all: () => items };
    const correr = new AsyncFunction('$', '$input', '$json', nodo.parameters.jsCode);
    return [await correr.call({ helpers }, ambito.$, $input, items[0].json)];
  },

  async readWriteFile({ nodo, items, ambito }) {
    const { operation, fileSelector, fileName, dataPropertyName } = nodo.parameters;
    const bien = [];
    const mal = [];
    for (const item of operation === 'read' ? items.slice(0, 1) : items) {
      const a = { ...ambito, $json: item.json };
      try {
        if (operation === 'read') bien.push(...leerArchivos(evaluar(fileSelector, a)));
        else {
          const ruta = evaluar(fileName, a);
          fs.writeFileSync(ruta, item.binary[dataPropertyName].datos);
          bien.push({ json: { ...item.json, fileName: ruta }, binary: item.binary });
        }
      } catch (e) {
        mal.push({ json: { error: /** @type {Error} */ (e).message } });
      }
    }
    return nodo.onError === 'continueRegularOutput' ? [[...bien, ...mal]] : [bien, mal];
  },

  async executeCommand({ nodo, ambito, dir, entorno }) {
    const comando = evaluar(nodo.parameters.command, ambito);
    if (!WINDOWS) throw new Error('los comandos del flow son de Windows');
    const r = await new Promise((resolve, reject) =>
      exec(
        comando,
        { cwd: dir, env: { ...process.env, ...entorno }, maxBuffer: 50 * 1024 * 1024, windowsHide: true },
        (e, stdout, stderr) =>
          // El mismo mensaje que arma n8n: lo que el comando escribió como error o, si no escribió nada, el código
          e
            ? reject(new Error(stderr.trim() || `Command failed with exit code ${e.code}`))
            : resolve({ exitCode: 0, stderr: stderr.trim(), stdout: stdout.trim() }),
      ),
    );
    return [[{ json: r }]];
  },

  async if({ nodo, items, ambito }) {
    const [c, ...otras] = nodo.parameters.conditions.conditions;
    if (otras.length) throw new Error(`"${nodo.name}" tiene más de una condición: correr_flujo.js no sabe seguirla`);
    const iguales = evaluar(c.leftValue, ambito) === evaluar(c.rightValue, ambito);
    const si = { equals: iguales, notEquals: !iguales }[c.operator.operation];
    if (si === undefined) throw new Error(`"${nodo.name}" usa una comparación que correr_flujo.js no conoce: ${c.operator.operation}`);
    return si ? [items, []] : [[], items];
  },

  async httpRequest({ nodo, ambito, api }) {
    if (!api) throw new Error('la prueba no simuló la API');
    const cuerpo = JSON.parse(evaluar(nodo.parameters.jsonBody, ambito));
    for (let intento = 1; ; intento++) {
      try {
        return [[{ json: await api(cuerpo) }]];
      } catch (e) {
        if (!nodo.retryOnFail || intento >= nodo.maxTries) throw e;
      }
    }
  },

  async respondToWebhook({ nodo, items, ambito, responder }) {
    const p = nodo.parameters;
    const encabezados = {};
    for (const { name, value } of p.options.responseHeaders?.entries || []) encabezados[name.toLowerCase()] = evaluar(value, ambito);
    const estado = p.options.responseCode || 200;
    if (p.respondWith === 'binary') responder({ estado, encabezados, datos: items[0].binary[p.inputDataFieldName].datos });
    else responder({ estado, encabezados, json: JSON.parse(evaluar(p.responseBody, ambito)) });
    return [items];
  },
};

// opciones: query, campos (los del formulario), archivos ({ cv: { fileName, texto } }), host
//   api: función que recibe el pedido a Claude y devuelve la respuesta de la API
//   internet: función para los pedidos que hace un nodo por su cuenta. entorno: variables para los comandos
// Devuelve { estado, json o datos, encabezados, recorrido (nombres de los nodos, en orden) }
async function pedir({ dir, flow, clave }, metodo, camino, opciones = {}) {
  const { query = { t: clave }, campos = {}, archivos = {}, host = 'localhost:5678', api, internet, entorno = {} } = opciones;
  const inicio = flow.nodes.find(
    n => n.type === 'n8n-nodes-base.webhook' && n.parameters.httpMethod === metodo && n.parameters.path === camino,
  );
  if (!inicio) throw new Error(`No hay un webhook ${metodo} ${camino}`);

  const salidas = {};
  const recorrido = [];
  let respuesta = null;
  const binary = Object.fromEntries(
    Object.entries(archivos).map(([k, a]) => {
      const datos = Buffer.isBuffer(a.texto) ? a.texto : Buffer.from(a.texto, 'utf8');
      return [k, { fileName: a.fileName, fileSize: String(datos.length), datos }];
    }),
  );
  const cola = [
    { nombre: inicio.name, items: [{ json: { headers: { host }, query: { ...query }, body: { ...campos } }, binary }], previo: '' },
  ];

  while (cola.length) {
    const { nombre, items, previo } = /** @type {any} */ (cola.shift());
    const nodo = flow.nodes.find(n => n.name === nombre);
    const tipo = nodo.type.replace('n8n-nodes-base.', '');
    recorrido.push(nombre);
    const $ = n => ({
      isExecuted: n in salidas,
      first: () => {
        if (!(n in salidas)) throw new Error(`Node '${n}' hasn't been executed`);
        return salidas[n][0];
      },
    });
    const ambito = { $, $json: items[0].json, $prevNode: { name: previo } };
    let porSalida;
    if (tipo === 'webhook') porSalida = [items];
    else {
      if (!CORREDORES[tipo]) throw new Error(`correr_flujo.js no conoce los nodos ${tipo} ("${nombre}")`);
      const responder = r => {
        if (!respuesta) respuesta = r;
      };
      try {
        porSalida = await CORREDORES[tipo]({ nodo, items, ambito, dir, api, internet, entorno, responder });
      } catch (e) {
        const { message } = /** @type {Error} */ (e);
        if (nodo.onError !== 'continueErrorOutput') throw new Error(`"${nombre}" cortó el flujo: ${message}`, { cause: e });
        porSalida = [[], [{ json: { error: message } }]];
      }
    }
    salidas[nombre] = porSalida.find(x => x && x.length) || [];
    const destinos = (flow.connections[nombre] || {}).main || [];
    porSalida.forEach((lista, i) => {
      if (lista && lista.length) for (const d of destinos[i] || []) cola.push({ nombre: d.node, items: lista, previo: nombre });
    });
  }
  if (!respuesta) throw new Error(`El flujo terminó sin contestar. Pasó por: ${recorrido.join(' > ')}`);
  return { .../** @type {any} */ (respuesta), recorrido };
}

module.exports = { crearProyecto, textoFijo, comoReferencia, OFERTA, URL_OFERTA, python, JUANA, ANA, RAIZ, WINDOWS };
