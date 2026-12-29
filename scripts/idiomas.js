// Herramienta para traducir el programa. Los textos están en idiomas/, un archivo por idioma (ver idiomas/README.md). Solo necesita Node.
//   node scripts/idiomas.js nuevo pt "Português"   crea idiomas/pt.json con los textos en inglés, para traducirlos (creates the file)
//   node scripts/idiomas.js revisar pt             dice qué falta y qué está mal; sin idioma, revisa todos (checks it)
//   node scripts/idiomas.js ver pt                 abre la página en ese idioma, con datos de ejemplo (previews it)
//   node scripts/idiomas.js generar                rehace extension/_locales/, que usan los navegadores
const fs = require('fs');
const path = require('path');
const { catalogos, textosDe, deVentana, CARPETA, CODIGO } = require('./textos_node.js');
const { ESTADOS_POSTULACION } = require('./comunes.js');

const RAIZ = path.join(__dirname, '..');
const LOCALES = path.join(RAIZ, 'extension', '_locales');
// Los mensajes de esta herramienta salen en español o en inglés: la usa gente que traduce a otros idiomas
const d = (es, en) => (deVentana().idioma === 'es' ? es : en);
const PLURALES = /#(zero|one|two|few|many|other)$/;
const leer = codigo => fs.readFileSync(path.join(CARPETA, `${codigo}.json`), 'utf8').replace(/^\ufeff/, '');
const unir = (lista, max = 8) =>
  lista.slice(0, max).join(', ') + (lista.length > max ? d(` y ${lista.length - max} más`, ` and ${lista.length - max} more`) : '');

// Lo que tiene que coincidir con el original: lo que se completa solo, los enlaces y las direcciones
const llaves = s => [...new Set(s.match(/\{\w+\}/g) || [])].sort();
const enlaces = s => [...s.matchAll(/\]\(([^)]*)\)/g)].map(m => m[1]).sort();
const direcciones = s => [...new Set(s.match(/(?:https?:\/\/|www\.)[^\s"')]+/gi) || [])].map(u => u.replace(/[.,]+$/, ''));
const negritas = s => (s.match(/\*\*/g) || []).length;

// texto: contenido del archivo. Devuelve { errores, avisos, faltan, iguales, total, hechos }
function revisar(codigo, texto, { es, en } = catalogos()) {
  const errores = [];
  const avisos = [];
  const nada = { errores, avisos, faltan: [], iguales: [], cortos: [], total: 0, hechos: 0 };
  if (!CODIGO.test(codigo)) {
    errores.push(
      d(
        `"${codigo}" no es un código de idioma. Usá el corto, en minúsculas: pt, fr, de, pt-BR.`,
        `"${codigo}" is not a language code. Use the short one, in lowercase: pt, fr, de, pt-BR.`,
      ),
    );
    return nada;
  }
  let c;
  try {
    c = JSON.parse(texto.replace(/^\ufeff/, ''));
  } catch (e) {
    const linea = (String(e.message).match(/line (\d+)/) || [])[1];
    errores.push(
      d(
        `El archivo no se puede leer${linea ? ` (línea ${linea})` : ''}: suele faltar una coma o una comilla. Detalle: ${e.message}`,
        `The file cannot be read${linea ? ` (line ${linea})` : ''}: usually a comma or a quote is missing. Details: ${e.message}`,
      ),
    );
    return nada;
  }
  if (!c || typeof c !== 'object' || Array.isArray(c)) {
    errores.push(
      d(
        'El archivo tiene que ser una lista de "clave": "texto" entre { y }.',
        'The file has to be a list of "key": "text" between { and }.',
      ),
    );
    return nada;
  }
  if (typeof c._idioma !== 'string' || !c._idioma.trim() || c._idioma.length > 40)
    errores.push(
      d(
        'Falta "_idioma": el nombre del idioma escrito en ese idioma, por ejemplo "Português".',
        '"_idioma" is missing: the name of the language, written in that language, for example "Português".',
      ),
    );
  const repetidas = [...texto.matchAll(/^\s*"([^"\\]+)"\s*:/gm)].map(m => m[1]).filter((k, i, t) => t.indexOf(k) !== i);
  if (repetidas.length) errores.push(d(`Claves repetidas: ${unir(repetidas)}`, `Repeated keys: ${unir(repetidas)}`));

  const base = k => k.replace(PLURALES, '');
  const originales = Object.keys(es).filter(k => !k.startsWith('_'));
  const conPlural = new Set(originales.filter(k => PLURALES.test(k)).map(base));
  const sobran = [];
  for (const [k, v] of Object.entries(c)) {
    if (k.startsWith('_')) continue;
    if (typeof v !== 'string') {
      errores.push(d(`${k}: el texto tiene que ir entre comillas`, `${k}: the text has to be in quotes`));
      continue;
    }
    const original = es[k] ?? (PLURALES.test(k) && conPlural.has(base(k)) ? es[`${base(k)}#other`] : undefined);
    if (original === undefined) {
      sobran.push(k);
      continue;
    }
    if (!v) continue;
    const [a, b] = [llaves(original), llaves(v)];
    // En singular se puede escribir "hace un día" y no usar {n}
    const faltan = a.filter(x => !b.includes(x) && !(x === '{n}' && PLURALES.test(k)));
    const demas = b.filter(x => !a.includes(x));
    if (faltan.length)
      errores.push(
        d(`${k}: falta ${faltan.join(' y ')}, que se completa solo`, `${k}: ${faltan.join(' and ')} is missing (the program fills it in)`),
      );
    if (demas.length)
      errores.push(d(`${k}: ${demas.join(' y ')} no está en el original`, `${k}: ${demas.join(' and ')} is not in the original`));
    if (negritas(v) % 2) errores.push(d(`${k}: hay un ** sin cerrar`, `${k}: there is an unclosed **`));
    else if (negritas(v) !== negritas(original))
      avisos.push(
        d(
          `${k}: el original tiene ${negritas(original) / 2} parte(s) en **negrita**`,
          `${k}: the original has ${negritas(original) / 2} part(s) in **bold**`,
        ),
      );
    if (String(enlaces(original)) !== String(enlaces(v)))
      errores.push(
        d(
          `${k}: los enlaces [texto](#seccion) tienen que apuntar a lo mismo que el original`,
          `${k}: the [text](#section) links have to point to the same place as the original`,
        ),
      );
    const nuevas = direcciones(v).filter(
      u =>
        !direcciones(original)
          .concat(direcciones((en || {})[k] || ''))
          .includes(u),
    );
    if (nuevas.length)
      errores.push(
        d(
          `${k}: trae una dirección que no está en el original: ${unir(nuevas)}`,
          `${k}: it has an address that is not in the original: ${unir(nuevas)}`,
        ),
      );
    if (/<\/?[a-z!]/i.test(v) && !/<\/?[a-z!]/i.test(original)) errores.push(d(`${k}: no se puede usar HTML`, `${k}: HTML is not allowed`));
    if (/[\u0000-\u0009\u000b-\u001f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(v))
      errores.push(d(`${k}: tiene un carácter invisible`, `${k}: it has an invisible character`));
    if (v.length > 200 + original.length * 3) errores.push(d(`${k}: es demasiado largo`, `${k}: it is too long`));
  }
  if (sobran.length) avisos.push(d(`Claves que el programa no usa: ${unir(sobran)}`, `Keys the program does not use: ${unir(sobran)}`));
  const claves = [...new Set(originales.map(base))];
  const tiene = k => !!(c[k] || c[`${k}#other`]);
  const faltan = claves.filter(k => !tiene(k));
  // Copiados de en.json y sin tocar. Los cortos pueden ser iguales de verdad ("Error", "PDF")
  const copiados =
    codigo === 'es' || codigo === 'en' || !en
      ? []
      : claves.filter(k => {
          const t = c[k] || c[`${k}#other`];
          return t && t === (en[k] || en[`${k}#other`]);
        });
  const largo = k => /\p{L}+\s+\p{L}+\s+\p{L}+/u.test((c[k] || c[`${k}#other`]).replace(/https?:\S+|\{\w+\}/g, ''));
  const iguales = copiados.filter(largo);
  const cortos = copiados.filter(k => !largo(k));
  return { errores, avisos, faltan, iguales, cortos, total: claves.length, hechos: claves.length - faltan.length - copiados.length };
}

function informe(codigo, r) {
  const l = [
    `idiomas/${codigo}.json: ${r.hechos} ${d('de', 'of')} ${r.total} ${d('textos traducidos', 'texts translated')}${r.total ? ` (${Math.floor((100 * r.hechos) / r.total)} %)` : ''}`,
  ];
  if (r.errores.length) l.push('', d('Hay que corregir:', 'To fix:'), ...r.errores.map(x => `  - ${x}`));
  if (r.avisos.length) l.push('', d('Conviene mirar:', 'Worth checking:'), ...r.avisos.map(x => `  - ${x}`));
  if (r.faltan.length)
    l.push(
      '',
      d(
        `Faltan ${r.faltan.length} (salen en inglés): ${unir(r.faltan, 20)}`,
        `${r.faltan.length} missing (shown in English): ${unir(r.faltan, 20)}`,
      ),
    );
  if (r.iguales.length)
    l.push(
      '',
      d(`Siguen en inglés ${r.iguales.length}: ${unir(r.iguales, 20)}`, `${r.iguales.length} still in English: ${unir(r.iguales, 20)}`),
    );
  if (r.cortos.length)
    l.push(
      '',
      d(
        `Cortos, iguales al inglés: ${r.cortos.length}. Está bien si en tu idioma se escriben así: ${unir(r.cortos, 20)}`,
        `Short and the same as in English: ${r.cortos.length}. That is fine if your language writes them the same way: ${unir(r.cortos, 20)}`,
      ),
    );
  if (!r.errores.length)
    l.push(
      '',
      r.faltan.length + r.iguales.length
        ? d('Se puede mandar así: lo que falta sale en inglés.', 'You can send it like this: whatever is missing is shown in English.')
        : d('Está completo.', 'It is complete.'),
    );
  return l.join('\n');
}

// Qué claves usa un código: las que nombra enteras ('error.url') y las que arma al correr (`trampa.${id}`). assemble.py hace lo mismo
function clavesDe(codigo, claves) {
  const enteras = new Set([...codigo.matchAll(/['"]([\w.-]+)['"]/g)].map(m => m[1]));
  const comienzos = [...new Set([...codigo.matchAll(/`([\w-]+\.)[\w.]*\$\{/g)].map(m => m[1]))];
  return new Set(claves.filter(k => k.startsWith('_') || enteras.has(k.replace(PLURALES, '')) || comienzos.some(c => k.startsWith(c))));
}

// ---------- _locales de la extensión ----------
// Los navegadores piden su propio formato, y cada archivo va completo: lo que falta se pone en inglés
function locales(todos = catalogos()) {
  const claves = Object.keys(todos.es).filter(k => k.startsWith('extension.'));
  return Object.fromEntries(
    Object.entries(todos)
      .filter(([c, t]) => claves.some(k => t[k]) && !revisar(c, JSON.stringify(t), todos).errores.length)
      .map(([c, t]) => [
        c.replace('-', '_'),
        JSON.stringify(
          Object.fromEntries(claves.map(k => [k.slice(10), { message: (t[k] || todos.en[k] || todos.es[k]).replace(/\$/g, '$$$$') }])),
          null,
          2,
        ) + '\n',
      ]),
  );
}
function generar(destino = LOCALES) {
  const todos = locales();
  fs.rmSync(destino, { recursive: true, force: true });
  for (const [c, texto] of Object.entries(todos)) {
    fs.mkdirSync(path.join(destino, c), { recursive: true });
    fs.writeFileSync(path.join(destino, c, 'messages.json'), texto);
  }
  return Object.keys(todos);
}

// ---------- La página con datos de ejemplo ----------
// Lo mismo que hace el nodo "Preparar página" (fuente_workflow/19_pagina.js)
function armarPagina({ idioma = 'auto', tema = 'auto', token = 'ejemplo', todos = catalogos() } = {}) {
  const poner = {
    __TEMA__: tema,
    __IDIOMA__: idioma,
    __TOKEN__: token,
    __TEXTOS_JS__: fs.readFileSync(path.join(__dirname, 'textos.js'), 'utf8'),
    __COMUNES_JS__: fs.readFileSync(path.join(__dirname, 'comunes.js'), 'utf8'),
    __IDIOMAS__: JSON.stringify(todos).replace(/</g, '\\u003c'),
  };
  return fs
    .readFileSync(path.join(RAIZ, 'web', 'index.html'), 'utf8')
    .replace(/__(?:TEMA|IDIOMA|TOKEN|TEXTOS_JS|COMUNES_JS|IDIOMAS)__/g, k => poner[k]);
}
// Respuestas inventadas, con el control y la detección de verdad: así se ven todos los textos sin n8n ni Claude
function respuestaDe(ruta, metodo, campos, T) {
  const { mdACv } = require('./md_parser.js');
  const { cobertura, terminosEn, textoDeCv } = require('./cobertura.js');
  const { validarCv } = require('./validador.js');
  const { detectarAts, perfilDe, ATS_LISTA, PERFILES } = require('./ats_detector.js');
  const { aMarkdown } = require('./cv_a_texto.js');
  const md = fs.readFileSync(path.join(RAIZ, 'cv_ejemplo.md'), 'utf8').replace(/\r\n/g, '\n');
  const { cv: cvBase, noTengo } = mdACv(md);
  if (ruta === 'maestro') return metodo === 'GET' ? { ok: true, existe: true, md } : { ok: true };
  if (ruta === 'ats')
    return metodo === 'GET'
      ? {
          ok: true,
          propios: [{ nombre: 'ATS X', dominios: ['ats-x.com'], tips: '', perfil: 'estandar' }],
          conocidos: ATS_LISTA.map(a => a.nombre),
          aviso: '',
          perfiles: Object.keys(PERFILES)
            .filter(p => p !== 'portal')
            .map(p => perfilDe(p, T))
            .map(({ id, nombre, resumen }) => ({ id, nombre, resumen })),
        }
      : { ok: true, mensaje: T('mis_ats.agregue', { nombre: 'ATS X', dominio: 'ats-x.com' }) };
  if (ruta === 'postulaciones') {
    const dia = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    const una = (n, puesto, estado, dias, extra) => ({
      carpeta: `${dia(n)}_100000_Acme_${n}`,
      empresa: 'Acme',
      puesto,
      url: 'https://jobs.lever.co/acme/1',
      ats: 'Lever',
      fecha: dia(n),
      estado,
      enviada: dias === null ? '' : dia(dias),
      dias,
      sinRespuesta: false,
      cv: 'cv.pdf',
      aviso: true,
      ...extra,
    });
    return {
      ok: true,
      avisos: [T('postu.rota', { carpeta: '2026-01-01_100000_X' })],
      estados: ESTADOS_POSTULACION,
      postulaciones: [
        una(1, 'Backend Developer', 'generada', null),
        una(2, 'Frontend Developer', 'enviada', 1),
        una(12, 'QA Analyst', 'enviada', 10, { sinRespuesta: true }),
        una(20, 'Data Analyst', 'entrevista', 18),
        una(30, 'DevOps', 'rechazo', 28),
      ],
    };
  }
  if (ruta === 'importar') return { ok: true, md, texto: md, avisos: [T('importar.convertido', { formato: 'PDF' })] };
  if (ruta !== 'procesar') return { ok: true };
  const aviso = 'Backend Developer Jr. C#, .NET, SQL Server, Docker, REST, Git.';
  const ats = detectarAts({ url: 'https://jobs.lever.co/acme/1', html: '<a href="https://jobs.lever.co/acme/1/apply">Apply</a>', T });
  const idioma = { cv: 'es', elegido: 'auto', aviso: 'es', nombre: 'Español' };
  const comun = {
    ok: true,
    modo: campos.modo,
    ats: { ...ats, otros: [] },
    oferta: { titulo: 'Backend Developer Jr.', empresa: 'Acme', ubicacion: 'Buenos Aires' },
    avisos: [T('aviso.largo')],
    idioma,
  };
  if (campos.modo === 'detectar')
    return {
      ...comun,
      ats: /^desconocido/.test(campos.puesto)
        ? detectarAts({ url: 'https://empresa.com', html: '<form action="https://otro-ats.com/x">', T })
        : comun.ats,
      cobertura: cobertura({ aviso, fuente: md }),
    };
  const base = 'CV_Juana_Ejemplo';
  const archivos = {
    ...Object.fromEntries(['pdf', 'docx', 'md', 'txt', 'tex'].map(x => [x, `${base}.${x}`])),
    informe: 'informe.md',
    json: 'cv.json',
    paginas: [],
  };
  const salida = {
    base,
    carpeta: '2026-01-01_100000_Acme',
    carpetaVisible: 'C:\\n8n-cv-ats\\salidas\\2026-01-01_100000_Acme',
    archivos,
    informe: `# ${T('informe.titulo')}`,
  };
  if (campos.modo === 'convertir')
    return {
      ok: true,
      modo: 'convertir',
      md: aMarkdown(cvBase),
      idioma,
      secciones: cvBase.sections.map(([titulo, x]) => ({ titulo, elementos: x.length })),
      nombre: cvBase.name,
      ...salida,
    };
  if (campos.modo === 'ordenar')
    return {
      ok: true,
      modo: 'ordenar',
      md: aMarkdown(cvBase),
      idioma: { cv: 'es' },
      sospechosos: ['Docker'],
      perdidas: ['Git'],
      cambios: ['...'],
      consejos: ['...'],
      ...salida,
    };
  // Un CV con mentiras de cada tipo, para que se vean todas las partes del control
  const cv = JSON.parse(JSON.stringify(cvBase));
  const items = cv.sections.flatMap(s => s[1]);
  items.find(x => x[0] === 'b')[1] += ' Docker, 40 %.';
  items.find(x => x[0] === 'job')[3] = '03/2021 - 12/2025';
  cv.headline += ' Senior';
  cv.sections.find(s => s[1].some(x => x[0] === 'proj'))[1].push(['proj', 'X | Angular', ''], ['b', 'X']);
  const lang = campos.modo === 'traducir' ? 'en' : 'es';
  const v = validarCv({ cv, cvBase, fuenteTexto: md, noTengo, lang: 'es', langFuente: 'es', oferta: '', terminosEn, textoDeCv, T });
  return {
    ...comun,
    control: v,
    sospechosos: v.sospechosos,
    perfil: ats.perfil,
    cobertura: cobertura({ aviso, fuente: md, adaptado: textoDeCv(v.cv) }),
    cubiertas: ['C#', '.NET'],
    faltantes: ['Docker'],
    cambios: ['...'],
    consejos: ['...'],
    md: aMarkdown(v.cv),
    idioma: { ...idioma, cv: lang },
    ...salida,
  };
}
function servir({ idioma = 'auto', puerto = 5699, token = 'ejemplo', todos } = {}) {
  const http = require('http');
  const servidor = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/' || u.pathname === '/webhook/cv') {
      // Se lee de nuevo en cada recarga, para ir viendo los cambios
      r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return r.end(armarPagina({ idioma, token, todos }));
    }
    if (!u.pathname.startsWith('/webhook/cv/')) {
      r.writeHead(404);
      return r.end();
    }
    const cuerpo = Buffer.concat(await q.toArray()).toString('utf8');
    const campos = Object.fromEntries([...cuerpo.matchAll(/name="(\w+)"\r\n\r\n([\s\S]*?)\r\n--/g)].map(m => [m[1], m[2]]));
    const T = todos ? require('./textos.js').crear(todos, u.searchParams.get('lang')) : textosDe(u.searchParams.get('lang'));
    if (u.pathname.endsWith('/archivo')) {
      r.writeHead(200, { 'Content-Type': 'text/plain' });
      return r.end('ejemplo');
    }
    let x;
    try {
      x = respuestaDe(u.pathname.split('/').pop(), q.method, campos, T);
    } catch (e) {
      x = { ok: false, message: e.message };
    }
    if (campos.puesto === 'error') x = { ok: false, paso: 'x', message: T('error.token') };
    r.writeHead(200, { 'Content-Type': 'application/json' });
    r.end(JSON.stringify(x));
  });
  return new Promise((ok, mal) => servidor.on('error', mal).listen(puerto, '127.0.0.1', () => ok(servidor)));
}

module.exports = { clavesDe, PLURALES, revisar, informe, locales, generar, armarPagina, servir };

async function main([orden, codigo, nombre]) {
  const existe = c => CODIGO.test(c || '') && fs.existsSync(path.join(CARPETA, `${c}.json`));
  if (orden === 'nuevo') {
    if (!CODIGO.test(codigo || '') || !nombre)
      throw new Error(d('Uso: node scripts/idiomas.js nuevo pt "Português"', 'Usage: node scripts/idiomas.js nuevo pt "Português"'));
    if (existe(codigo))
      throw new Error(
        d(
          `idiomas/${codigo}.json ya existe. Para ver qué le falta: node scripts/idiomas.js revisar ${codigo}`,
          `idiomas/${codigo}.json already exists. To see what is missing: node scripts/idiomas.js revisar ${codigo}`,
        ),
      );
    const nuevo = leer('en')
      .replace(/"_idioma": .*,/, () => `"_idioma": ${JSON.stringify(nombre)},`)
      .replace(/"_autor": .*,/, '"_autor": "",');
    fs.writeFileSync(path.join(CARPETA, `${codigo}.json`), nuevo);
    console.log(
      d(
        `Listo: idiomas/${codigo}.json. Traducí los textos de la derecha y después corré:\n  node scripts/idiomas.js revisar ${codigo}\n  node scripts/idiomas.js ver ${codigo}`,
        `Done: idiomas/${codigo}.json. Translate the texts on the right and then run:\n  node scripts/idiomas.js revisar ${codigo}\n  node scripts/idiomas.js ver ${codigo}`,
      ),
    );
  } else if (orden === 'revisar') {
    if (codigo && !existe(codigo)) throw new Error(d(`No existe idiomas/${codigo}.json`, `idiomas/${codigo}.json does not exist`));
    const todos = codigo
      ? [codigo]
      : fs
          .readdirSync(CARPETA)
          .filter(f => f.endsWith('.json'))
          .map(f => f.slice(0, -5));
    const textos = todos.map(c => {
      const r = revisar(c, leer(c));
      if (r.errores.length) process.exitCode = 1;
      return informe(c, r);
    });
    console.log(textos.join('\n\n'));
    // En GitHub, el resultado también queda en el resumen del control, para quien no usa la terminal
    if (process.env.GITHUB_STEP_SUMMARY)
      fs.appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        `## Traducciones / Translations\n\n${textos.map(t => '```text\n' + t.replace(/```/g, "'''") + '\n```').join('\n')}\n`,
      );
  } else if (orden === 'ver') {
    if (codigo && !existe(codigo)) throw new Error(d(`No existe idiomas/${codigo}.json`, `idiomas/${codigo}.json does not exist`));
    const s = await servir({ idioma: codigo || 'auto' });
    const url = `http://localhost:${s.address().port}/`;
    console.log(
      d(
        `La página con datos de ejemplo está en ${url}\nCambiá idiomas/${codigo || 'xx'}.json y recargala con F5. Para terminar: Ctrl+C.`,
        `The page with sample data is at ${url}\nChange idiomas/${codigo || 'xx'}.json and reload it with F5. To finish: Ctrl+C.`,
      ),
    );
    if (process.stdout.isTTY)
      require('child_process').exec(
        process.platform === 'win32' ? `start "" ${url}` : `${process.platform === 'darwin' ? 'open' : 'xdg-open'} ${url}`,
        () => {},
      );
  } else if (orden === 'generar') {
    console.log(`extension/_locales: ${generar().join(', ')}`);
  } else {
    console.log(
      fs
        .readFileSync(__filename, 'utf8')
        .split('\n')
        .slice(0, 5)
        .map(l => l.replace(/^\/\/ ?/, ''))
        .join('\n'),
    );
    if (orden) process.exitCode = 1;
  }
}
if (require.main === module)
  main(process.argv.slice(2)).catch(e => {
    console.error(
      e.code === 'EADDRINUSE'
        ? d('Ya hay una vista previa abierta en http://localhost:5699/', 'There is already a preview open at http://localhost:5699/')
        : e.message,
    );
    process.exitCode = 1;
  });
