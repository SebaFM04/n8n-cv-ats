// Captura cómo anda hoy cada flujo, de punta a punta: un pedido como el de la página, lo que contesta y lo que queda en el disco.
// Corre en una copia temporal, con un CV inventado y sin internet. La única parte simulada es la respuesta de la API (ver correr_flujo.js).
// Los resultados largos se comparan con pruebas/esperado. Si el cambio es a propósito: node pruebas/probar_flujos.js --actualizar
// En Linux se saltean los flujos que corren comandos: son de Windows.
// Uso: node pruebas/probar_flujos.js
const fs = require('fs');
const http = require('http');
const { crearProyecto, JUANA, ANA, WINDOWS } = require('./correr_flujo.js');
const { ver, iguales, referencia, fin } = require('./comprobar.js');
const { mdACv } = require('../scripts/md_parser.js');
const { LEGITIMOS, aplicar } = require('./trampas.js');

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
const AVISO =
  'Backend Developer Jr.\nBuscamos una persona con C#, .NET y SQL Server para sumarse a nuestro equipo. Requisitos: experiencia con APIs REST y Git. Valoramos Docker.';
const URL_OFERTA = 'https://jobs.lever.co/inventada/1';

const p = crearProyecto();
const recorridos = new Set();
const pedir = async (proyecto, ...x) => {
  const r = await proyecto.pedir(...x);
  r.recorrido.forEach(n => recorridos.add(n));
  return r;
};
const procesar = (campos, opciones = {}, proyecto = p) => pedir(proyecto, 'POST', 'cv/procesar', { campos, ...opciones });
const falla = r => [r.estado, r.json.ok, r.json.paso, r.json.message];

// Lo que cambia en cada corrida: la carpeta temporal, la fecha y la hora
const fijo = x => {
  const texto = typeof x === 'string' ? x : JSON.stringify(x, null, 2) + '\n';
  const barras = p.dir.replace(/\//g, '\\');
  return [barras.replace(/\\/g, '\\\\'), barras, p.dir.replace(/\\/g, '/')]
    .reduce((t, dir) => t.split(dir).join('<PROYECTO>'), texto)
    .replace(/\d{4}-\d{2}-\d{2}([_ ])\d{6}/g, '<FECHA>$1<HORA>')
    .replace(/\d{4}-\d{2}-\d{2}/g, '<FECHA>');
};
const carpetaDe = r => `salidas/${r.json.carpeta}`;
const archivosDe = r => fs.readdirSync(p.ruta(carpetaDe(r))).sort();
// md e informe ya se comparan aparte, como archivos
const comoReferencia = respuesta => ({ ...respuesta, md: undefined, informe: undefined });
const guardarReferencias = (flujo, r, archivos) => {
  referencia(`${flujo}/respuesta.json`, fijo(comoReferencia(r.json)));
  for (const a of archivos) referencia(`${flujo}/${a}`, fijo(p.leer(carpetaDe(r), a)));
};

// Claude simulado: anota lo que le piden y contesta lo que diga la prueba
const claude = respuesta => {
  const pedidos = [];
  const api = async cuerpo => {
    pedidos.push(cuerpo);
    if (respuesta instanceof Error) throw respuesta;
    return typeof respuesta === 'string' ? { content: [{ type: 'text', text: respuesta }] } : respuesta;
  };
  return { api, pedidos };
};
const INFORME = {
  puesto: '',
  empresa: '',
  palabras_clave_cubiertas: ['C#'],
  palabras_clave_faltantes: ['Docker'],
  cambios: ['Un cambio'],
  consejos: ['Un consejo'],
};
// Trae "Go" y "MCP", que no están en el CV, y deja afuera un proyecto: así queda capturado también el control
const EJEMPLO = JSON.parse(p.leer('pruebas/respuesta_claude_ejemplo.json'));
const pedidoComoTexto = c => `===== system\n${c.system}\n\n===== user\n${c.messages[0].content}\n`;

// ---------- Flujos que no corren comandos: andan en los dos sistemas
async function sinComandos() {
  let r = await pedir(p, 'GET', 'cv', { query: {} });
  const pagina = r.datos.toString('utf8');
  ver(
    'página: sale completa y con la clave local',
    r.estado === 200 &&
      r.encabezados['cache-control'] === 'no-store' &&
      pagina.includes(p.clave) &&
      !/__(TOKEN|TEMA|IDIOMAS|TEXTOS_JS|COMUNES_JS)__|__WEB_\w/.test(pagina) &&
      pagina.includes('const esContacto = '),
  );
  r = await pedir(p, 'GET', 'cv', { query: {}, host: 'otro.example.com' });
  iguales('página: con otro dominio no sale', falla(r).slice(0, 3), [500, false, 'Preparar página']);

  await pedir(p, 'POST', 'cv/tema', { campos: { tema: 'oscuro', idioma: 'en' } });
  iguales('tema: queda en preferencias.json', JSON.parse(p.leer('preferencias.json')), { tema: 'oscuro', idioma: 'en' });
  r = await pedir(p, 'GET', 'cv', { query: {} });
  ver('tema: la página siguiente ya sale con él', /<html[^>]*data-tema="oscuro"/.test(r.datos.toString('utf8')));

  // Sin la clave local no entra ningún webhook, y no se escribe nada
  const antes = fs.readdirSync(p.dir).join();
  for (const w of p.flow.nodes.filter(
    n => n.type.endsWith('.webhook') && !(n.parameters.path === 'cv' && n.parameters.httpMethod === 'GET'),
  )) {
    const { httpMethod, path: camino } = w.parameters;
    r = await pedir(p, httpMethod, camino, {
      query: { t: 'otra' },
      campos: { modo: 'convertir', md: ANA, tema: 'claro', nombre: 'X', dominio: 'x.com' },
      archivos: { archivo: { fileName: 'cv.md', texto: ANA } },
    });
    ver(
      `sin la clave: ${httpMethod} ${camino} se rechaza`,
      r.estado === 500 && /no salió de la página/.test(r.json.message),
      JSON.stringify(r.json),
    );
  }
  iguales('sin la clave: no se escribió nada', fs.readdirSync(p.dir).join(), antes);

  r = await pedir(p, 'GET', 'cv/maestro');
  iguales('leer el CV: manda el maestro', r.json, { ok: true, existe: true, ejemplo: false, md: ANA });

  // Detectar
  r = await procesar({ modo: 'detectar', url: URL_OFERTA }, { archivos: { oferta: { fileName: 'oferta.html', texto: OFERTA } } });
  referencia('detectar/respuesta.json', fijo(r.json));
  iguales('detectar: no crea ninguna carpeta', fs.readdirSync(p.ruta('salidas')).length, 0);
  ver('detectar: no arma el pedido a Claude', !r.recorrido.includes('Armar pedido a Claude'));
  r = await procesar({ modo: 'detectar', aviso: AVISO, puesto: 'Dev', empresa: 'Acme' });
  iguales(
    'detectar con texto pegado',
    [r.json.ats.nombre, r.json.oferta, r.json.idioma.cv],
    ['No identificado', { titulo: 'Dev', empresa: 'Acme', ubicacion: '' }, 'es'],
  );

  // Mis ATS: lo que se agrega lo usa la detección siguiente
  const enAtsPropio = { modo: 'detectar', url: 'https://empleos.mi-ats.com/1', aviso: AVISO };
  r = await procesar(enAtsPropio);
  iguales('Mis ATS: antes de agregarlo no lo reconoce', r.json.ats.nombre, 'No identificado');
  r = await pedir(p, 'POST', 'cv/ats', { campos: { nombre: 'Mi ATS', dominio: 'mi-ats.com', tips: 'Un consejo' } });
  ver('Mis ATS: agregar contesta con la lista', r.json.ok && r.json.propios.map(x => x.nombre).join() === 'Mi ATS', JSON.stringify(r.json));
  r = await procesar(enAtsPropio);
  iguales('Mis ATS: después sí', [r.json.ats.nombre, r.json.ats.propio, r.json.ats.tips], ['Mi ATS', true, 'Un consejo']);
  r = await pedir(p, 'GET', 'cv/ats');
  ver('Mis ATS: la lista trae el propio y los conocidos', r.json.propios.length === 1 && r.json.conocidos.length > 10);

  // Errores: el paso y el motivo que ve la página
  r = await procesar({ modo: 'adaptar' });
  iguales('error: sin oferta', falla(r).slice(0, 3), [500, false, 'Obtener entradas']);
  ver('error: sin oferta, dice qué hacer', /Pegá la URL/.test(r.json.message), r.json.message);
  const oferta = { modo: 'adaptar', aviso: AVISO };
  for (const [que, respuesta, motivo] of /** @type {[string, any, RegExp][]} */ ([
    ['Claude contesta algo que no es JSON', 'Perdón, no puedo ayudarte con eso.', /Perdón, no puedo/],
    ['la respuesta de Claude llega cortada', '{"cv":{"headline":"Dev","sections":[["PERFIL', /"headline":"Dev"/],
    ['Claude contesta vacío', { content: [], stop_reason: 'end_turn' }, /end_turn/],
    ['a la respuesta le faltan las secciones', '{"cv":{"headline":"Dev"},"informe":{}}', /./],
  ])) {
    r = await procesar(oferta, { api: claude(respuesta).api });
    ver(
      `error: ${que}`,
      r.estado === 500 && r.json.paso === 'Validar respuesta de Claude' && motivo.test(r.json.message),
      JSON.stringify(r.json),
    );
  }
  const caida = claude(new Error('401 - invalid x-api-key'));
  r = await procesar(oferta, { api: caida.api });
  iguales('error: falla la API', falla(r), [500, false, 'Claude API', '401 - invalid x-api-key']);
  iguales('error: a la API se le insiste una vez', caida.pedidos.length, 2);
  iguales('error: si Claude falla no queda ninguna carpeta', fs.readdirSync(p.ruta('salidas')).length, 0);

  // Todo lo que se rechaza antes de hacer nada, con el motivo tal cual lo ve la página. Si cambiás un texto a propósito: --actualizar
  const P = 'cv/procesar';
  const txt = (fileName, texto) => ({ fileName, texto });
  const rechazos = {};
  for (const [que, camino, campos, archivos] of /** @type {[string, string, any, any?][]} */ ([
    ['adaptar sin oferta', P, { modo: 'adaptar' }],
    ['aviso pegado muy corto', P, { modo: 'adaptar', aviso: 'Buscamos dev' }],
    ['oferta que no es una dirección', P, { modo: 'detectar', url: 'ftp://empleos.com/1' }],
    ['corregir en una carpeta de afuera', P, { modo: 'regenerar', carpeta: '..\\..', base: 'x' }],
    ['corregir sin el CV', P, { modo: 'regenerar', carpeta: '2026-01-01_000000_X', base: 'CV_X' }],
    ['ordenar sin archivo', P, { modo: 'ordenar' }],
    ['ordenar un archivo casi vacío', P, { modo: 'ordenar' }, { cv: txt('cv.txt', 'Ana') }],
    ['un CV sin nombre', P, { modo: 'convertir' }, { cv: txt('cv.md', 'hola') }],
    ['guardar un CV vacío', 'cv/maestro', { md: ' ' }],
    ['guardar un CV larguísimo', 'cv/maestro', { md: '# Ana\n' + 'x'.repeat(200000) }],
    ['guardar un CV sin nombre', 'cv/maestro', { md: '## X\n\n- y' }],
    ['guardar un CV sin secciones', 'cv/maestro', { md: '# Ana\n\nDev' }],
    ['importar sin archivo', 'cv/importar', {}],
    ['importar un formato que no se lee', 'cv/importar', {}, { archivo: txt('cv.odt', 'x') }],
    ['importar un archivo vacío', 'cv/importar', {}, { archivo: txt('cv.txt', '') }],
    ['importar un archivo muy pesado', 'cv/importar', {}, { archivo: txt('cv.txt', 'x'.repeat(5 * 1024 * 1024 + 1)) }],
    ['ATS con nombre corto', 'cv/ats', { nombre: 'M', dominio: 'mi-ats.com' }],
    ['ATS con dominio mal', 'cv/ats', { nombre: 'Mío', dominio: 'mi ats' }],
    ['ATS que ya se conoce', 'cv/ats', { nombre: 'Palanca', dominio: 'jobs.lever.co' }],
    ['ATS que es un portal', 'cv/ats', { nombre: 'Portal', dominio: 'www.linkedin.com' }],
    ['ATS con el dominio de otro', 'cv/ats', { nombre: 'Otro', dominio: 'mi-ats.com' }],
    ['tema que no existe', 'cv/tema', { tema: 'violeta', idioma: 'es' }],
    ['idioma que no existe', 'cv/tema', { tema: 'claro', idioma: '../x' }],
    ['postulación de afuera de salidas', 'cv/postulaciones', { carpeta: '..', estado: 'enviada' }],
    ['postulación con un estado que no existe', 'cv/postulaciones', { carpeta: '2026-01-01_000000_X', estado: 'contratada' }],
  ])) {
    r = await pedir(p, 'POST', camino, { campos, archivos });
    rechazos[que] = r.json.ok === false ? `${r.json.paso}: ${r.json.message}` : r.json;
  }
  referencia('errores/rechazos.json', fijo(rechazos));

  // Una página guardada desde el navegador puede no estar en UTF-8
  const enLatin1 = '<meta charset="iso-8859-1"><title>Diseñador</title><p>Buscamos una persona con inglés para clínicas</p>';
  r = await procesar({ modo: 'detectar' }, { archivos: { oferta: { fileName: 'oferta.html', texto: Buffer.from(enLatin1, 'latin1') } } });
  iguales('página guardada que no está en UTF-8: conserva los acentos', r.json.oferta.titulo, 'Diseñador');

  // Un CV con BOM: así lo guardan algunos editores ("UTF-8 con BOM")
  p.escribir('cv_maestro.md', '\ufeff' + ANA);
  r = await procesar({ ...oferta, modo: 'detectar' });
  iguales('un cv_maestro.md en "UTF-8 con BOM" se lee', [r.json.ok, r.json.modo], [true, 'detectar']);
  p.escribir('cv_maestro.md', ANA);

  // Recién instalado: el maestro es el de ejemplo, o todavía no está
  const nuevo = crearProyecto({ maestro: JUANA });
  try {
    r = await procesar(oferta, {}, nuevo);
    ver('recién instalado: no adapta el CV de ejemplo', r.json.paso === 'Preparar CV fuente' && /Juana Ejemplo/.test(r.json.message));
    fs.rmSync(nuevo.ruta('cv_maestro.md'));
    r = await pedir(nuevo, 'GET', 'cv/maestro');
    iguales('sin cv_maestro.md: el editor abre el de ejemplo', [r.json.existe, r.json.ejemplo], [false, true]);
    r = await procesar({ modo: 'convertir' }, {}, nuevo);
    iguales('sin cv_maestro.md: convertir avisa', falla(r), [500, false, 'Leer cv_maestro.md', 'No file(s) found']);
  } finally {
    nuevo.borrar();
  }
}

// ---------- Flujos que corren los comandos de verdad: carpetas, PDF, DOCX, importar, descargar
async function conComandos() {
  // Adaptar con la API
  const c = claude(EJEMPLO);
  const pedidoAdaptar = { modo: 'adaptar', url: URL_OFERTA, notas: 'Destacar los tests' };
  const conOferta = { archivos: { oferta: { fileName: 'oferta.html', texto: OFERTA } } };
  const adaptado = await procesar(pedidoAdaptar, { ...conOferta, api: c.api });
  const base = 'Ana_Prueba_CV_Empresa_Inventada_S_A';
  const TODOS = ['.docx', '.md', '.pdf', '.tex', '.txt', '_p1.png'].map(x => base + x);
  iguales('adaptar: un solo pedido a Claude', c.pedidos.length, 1);
  iguales('adaptar: archivos de la carpeta', archivosDe(adaptado), [...TODOS, 'aviso.txt', 'cv.json', 'informe.md', 'postulacion.json']);
  iguales('adaptar: la vista previa apunta a páginas que están', adaptado.json.archivos.paginas, [`${base}_p1.png`]);
  guardarReferencias('adaptar', adaptado, [
    'informe.md',
    'cv.json',
    `${base}.md`,
    `${base}.txt`,
    `${base}.tex`,
    'postulacion.json',
    'aviso.txt',
  ]);
  referencia('adaptar/pedido.txt', fijo(pedidoComoTexto(c.pedidos[0])));
  // "Qué cambió" tiene que contar todo lo que Claude quitó o agregó
  const { cambios } = adaptado.json.control;
  iguales(
    '"Qué cambió" dice que se quitaron, aunque sus palabras aparezcan en otras partes',
    ['Consultas y procedimientos almacenados en SQL Server.', 'Curso de Angular | Plataforma Ejemplo | 2024'].map(x =>
      cambios.some(y => y.estado === 'omitida' && y.fuente === x),
    ),
    [true, true],
  );
  iguales(
    '"Qué cambió" marca una línea a la que se le agregó "Go"',
    cambios.find(x => x.adaptado === 'Lenguajes: C#, TypeScript, SQL, Go').estado,
    'reescrita',
  );
  referencia('adaptar/pedido_opciones.json', { ...c.pedidos[0], system: undefined, messages: undefined });

  // Con Claude Code sale lo mismo, menos el motor que figura en el informe
  const entorno = { CV_CLAUDE_BIN: p.ruta('pruebas', 'claude_falso', 'claude.cmd') };
  const conCc = await procesar({ ...pedidoAdaptar, motor: 'claude_code' }, { ...conOferta, entorno });
  iguales('Claude Code: el mismo cv.json que con la API', p.leer(carpetaDe(conCc), 'cv.json'), p.leer(carpetaDe(adaptado), 'cv.json'));
  const motor = /\n\*\*Generado con:[^\n]*/;
  iguales('Claude Code: el mismo informe', fijo(conCc.json.informe).replace(motor, ''), fijo(adaptado.json.informe).replace(motor, ''));
  ver('Claude Code: el pedido se borra', !fs.readdirSync(p.ruta('salidas')).some(x => x.startsWith('.pedido_')));
  let r = await procesar({ ...pedidoAdaptar, motor: 'claude_code' }, { ...conOferta, entorno: { CV_CLAUDE_BIN: p.ruta('no_existe.exe') } });
  ver(
    'Claude Code: si no está instalado, avisa',
    r.json.paso === 'Leer respuesta de Claude Code' && /No encontré Claude Code/.test(r.json.message),
    JSON.stringify(r.json),
  );

  // Corregir la versión adaptada: misma carpeta, y el informe y la postulación no se tocan
  const quietos = ['informe.md', 'postulacion.json', 'aviso.txt'];
  const antes = quietos.map(a => p.leer(carpetaDe(adaptado), a));
  const corregido = adaptado.json.md.replace(
    'Tests unitarios con NUnit para servicios de backend.',
    'Tests unitarios con NUnit, corregido a mano.',
  );
  ver('corregir: el texto de prueba cambió', corregido !== adaptado.json.md);
  r = await procesar(
    { modo: 'regenerar', carpeta: adaptado.json.carpeta, base, idioma: 'es' },
    { archivos: { cv: { fileName: 'cv.md', texto: corregido } } },
  );
  iguales('corregir: queda en la misma carpeta', [r.json.carpeta, r.json.md], [adaptado.json.carpeta, corregido]);
  ver(
    'corregir: cambian todos los formatos de texto',
    ['cv.json', `${base}.md`, `${base}.txt`, `${base}.tex`].every(a => p.leer(carpetaDe(r), a).includes('corregido a mano')),
  );
  iguales(
    'corregir: no toca el informe, la postulación ni el aviso',
    quietos.map(a => p.leer(carpetaDe(r), a)),
    antes,
  );
  iguales('corregir: no toca el CV maestro', p.leer('cv_maestro.md'), ANA);

  // Mis postulaciones: aparecen las adaptadas, no las convertidas
  r = await pedir(p, 'GET', 'cv/postulaciones');
  iguales(
    'postulaciones: están las dos adaptadas',
    r.json.postulaciones.map(x => [x.empresa, x.puesto, x.ats, x.estado, x.cv]),
    Array(2).fill(['Empresa Inventada S.A.', 'Desarrollador/a Backend .NET Jr.', 'Lever', 'generada', `${base}.pdf`]),
  );
  r = await pedir(p, 'POST', 'cv/postulaciones', { campos: { carpeta: adaptado.json.carpeta, estado: 'enviada' } });
  iguales(
    'postulaciones: cambiar el estado contesta con la lista nueva',
    r.json.postulaciones.filter(x => x.estado === 'enviada').length,
    1,
  );
  iguales('postulaciones: y queda en el archivo', JSON.parse(p.leer(carpetaDe(adaptado), 'postulacion.json')).estado, 'enviada');
  fs.mkdirSync(p.ruta('salidas', '2026-01-01_000000_Nula'));
  p.escribir('salidas/2026-01-01_000000_Nula/postulacion.json', 'null');
  r = await pedir(p, 'GET', 'cv/postulaciones');
  iguales(
    'un postulacion.json que dice null se avisa y no molesta a las demás',
    [r.json.postulaciones.length > 0, r.json.avisos],
    [true, ['No pude leer postulacion.json de 2026-01-01_000000_Nula.']],
  );
  r = await pedir(p, 'POST', 'cv/postulaciones', { campos: { carpeta: '2026-01-01_000000_Nula', estado: 'enviada' } });
  iguales(
    'y cambiarle el estado avisa sin pisarla',
    [r.json.message, p.leer('salidas/2026-01-01_000000_Nula/postulacion.json')],
    ['No pude leer postulacion.json de 2026-01-01_000000_Nula.', 'null'],
  );

  // Descargar
  const pdf = fs.readFileSync(p.ruta(carpetaDe(adaptado), `${base}.pdf`));
  r = await pedir(p, 'GET', 'cv/archivo', { query: { t: p.clave, carpeta: adaptado.json.carpeta, nombre: `${base}.pdf` } });
  ver('descargar: el PDF llega entero', pdf.equals(r.datos) && pdf.subarray(0, 5).toString() === '%PDF-');
  iguales('descargar: con su nombre y su tipo', r.encabezados, {
    'content-type': 'application/pdf',
    'content-disposition': `attachment; filename="${base}.pdf"`,
  });
  r = await pedir(p, 'GET', 'cv/archivo', { query: { t: p.clave, carpeta: adaptado.json.carpeta, nombre: `${base}.pdf`, ver: '1' } });
  ver('descargar: con ver=1 se abre en el navegador', r.encabezados['content-disposition'].startsWith('inline'));
  r = await pedir(p, 'GET', 'cv/archivo', { query: { t: p.clave, carpeta: adaptado.json.carpeta, nombre: 'otro.pdf' } });
  iguales('descargar: uno que no está', falla(r), [500, false, 'Leer archivo', 'No file(s) found']);
  r = await pedir(p, 'GET', 'cv/archivo', { query: { t: p.clave, carpeta: '..', nombre: 'cv_maestro.md' } });
  iguales('descargar: nada de afuera de salidas', falla(r).slice(0, 3), [500, false, 'Validar archivo pedido']);

  // Convertir el maestro
  r = await procesar({ modo: 'convertir' });
  iguales('convertir: archivos de la carpeta', archivosDe(r), [
    ...['.docx', '.md', '.pdf', '.tex', '.txt', '_p1.png'].map(x => `Ana_Prueba_CV${x}`),
    'cv.json',
    'informe.md',
  ]);
  guardarReferencias('convertir', r, ['informe.md', 'cv.json', 'Ana_Prueba_CV.md', 'Ana_Prueba_CV.txt', 'Ana_Prueba_CV.tex']);
  const convertido = r;

  const EN =
    '# Ana\n\nDeveloper\n\nana@example.com\n\n## WORK EXPERIENCE\n\n### **Acme** | Developer | *2024*\n\n- I worked with the team and built services for the company.\n';
  r = await procesar({ modo: 'convertir' }, { archivos: { cv: { fileName: 'cv.md', texto: EN } } });
  iguales(
    'un CV en inglés convertido lleva los metadatos en inglés',
    [JSON.parse(p.leer(carpetaDe(r), 'cv.json')).lang, p.leer(carpetaDe(r), 'Ana_CV.tex').match(/pdfsubject=\{[^}]*\}/)?.[0]],
    ['en', 'pdfsubject={Resume}'],
  );

  // Importar lo que se generó: vuelve el mismo CV y no queda ninguna copia
  for (const ext of ['docx', 'txt', 'tex', 'md']) {
    const texto = fs.readFileSync(p.ruta(carpetaDe(convertido), `Ana_Prueba_CV.${ext}`));
    r = await pedir(p, 'POST', 'cv/importar', { archivos: { archivo: { fileName: `Currículum de Ana.${ext}`, texto } } });
    iguales(`importar ${ext}: vuelve el mismo CV`, mdACv(r.json.md || '').cv, mdACv(ANA).cv);
    iguales(`importar ${ext}: dice qué leyó`, [r.json.ok, r.json.nombre, r.json.formato], [true, `Currículum de Ana.${ext}`, ext]);
  }
  iguales('importar: no quedan copias', fs.readdirSync(p.ruta('importados')), []);
  r = await pedir(p, 'POST', 'cv/importar', { archivos: { archivo: { fileName: 'cv.docx', texto: 'no es un docx' } } });
  ver('importar: un archivo dañado avisa', r.json.paso === 'CV importado' && /dañado/.test(r.json.message), JSON.stringify(r.json));

  // Traducir
  const t = claude(
    JSON.stringify({
      cv: aplicar(
        LEGITIMOS.find(x => x.id === 'en_igual'),
        mdACv(ANA).cv,
      ),
      informe: INFORME,
    }),
  );
  r = await procesar({ modo: 'traducir' }, { api: t.api });
  guardarReferencias('traducir', r, ['informe.md', 'cv.json']);
  referencia('traducir/pedido.txt', fijo(pedidoComoTexto(t.pedidos[0])));
  ver('traducir: los archivos llevan _EN', archivosDe(r).includes('Ana_Prueba_CV_EN.pdf'), archivosDe(r).join());

  // Ordenar un CV importado: Claude trae también el nombre y el contacto. Agrega una empresa y una tecnología que no estaban
  const { name, contact, headline, sections } = mdACv(ANA).cv;
  const ordenado = JSON.parse(JSON.stringify({ name, contact, headline, sections, keywords: '' }));
  ordenado.sections[1][1].push(['job', 'Analista', 'Banco Inventado', '2020 - 2021'], ['b', 'Reportes con Kubernetes.']);
  const od = claude(JSON.stringify({ cv: ordenado, informe: INFORME }));
  r = await procesar(
    { modo: 'ordenar' },
    {
      api: od.api,
      archivos: {
        cv: { fileName: 'cv_importado.txt', texto: convertido.json.archivos && p.leer(carpetaDe(convertido), 'Ana_Prueba_CV.txt') },
      },
    },
  );
  guardarReferencias('ordenar', r, ['informe.md', 'cv.json']);
  referencia('ordenar/pedido.txt', fijo(pedidoComoTexto(od.pedidos[0])));
  ordenado.sections[1][1].push(['job', 'Pasante', '', '2019']);
  r = await procesar(
    { modo: 'ordenar' },
    { api: claude(JSON.stringify({ cv: ordenado, informe: INFORME })).api, archivos: { cv: { fileName: 'cv.txt', texto: ANA } } },
  );
  iguales('ordenar: un trabajo inventado sin empresa se marca con el puesto', r.json.sospechosos.at(-1), 'Trabajo no reconocido: Pasante');

  // Descargar la oferta de una URL, servida desde acá
  const servidor = http.createServer((req, res) => {
    const latin1 = req.url === '/latin1';
    res.writeHead(200, { 'Content-Type': `text/html; charset=${latin1 ? 'iso-8859-1' : 'utf-8'}` });
    res.end(Buffer.from(OFERTA, latin1 ? 'latin1' : 'utf8'));
  });
  await new Promise(listo => servidor.listen(0, '127.0.0.1', () => listo(null)));
  try {
    const { port } = /** @type {import('net').AddressInfo} */ (servidor.address());
    const local = { entorno: { CV_PERMITIR_LOCAL: `localhost:${port}` } };
    r = await procesar({ modo: 'detectar', url: `http://localhost:${port}/oferta` }, local);
    ver('URL: baja la página antes de detectar', r.recorrido.includes('Oferta descargada'));
    iguales('URL: lee la oferta', r.json.oferta, {
      titulo: 'Desarrollador/a Backend .NET Jr.',
      empresa: 'Empresa Inventada S.A.',
      ubicacion: 'Buenos Aires, AR',
    });
    const claves = x => /** @type {any[]} */ (x.json.cobertura.terminos).map(y => y.nombre);
    const enUtf8 = claves(r);
    r = await procesar({ modo: 'adaptar', url: `http://localhost:${port}/latin1` }, { ...local, api: claude(EJEMPLO).api });
    const aviso = p.leer(carpetaDe(r), 'aviso.txt');
    iguales(
      'URL: una oferta que no está en UTF-8 conserva los acentos',
      aviso.match(/software de turnos para \S+/)?.[0],
      'software de turnos para clínicas.',
    );
    iguales('URL: y las palabras clave del aviso', claves(r), enUtf8);
    r = await procesar({ modo: 'detectar', url: `http://localhost:${port}/oferta` });
    ver(
      'URL: una dirección de esta PC no se abre',
      r.json.paso === 'Oferta descargada' && /red local/.test(r.json.message),
      JSON.stringify(r.json),
    );
  } finally {
    servidor.close();
  }

  // Guardar el CV
  const NUEVO = ANA.replace('Trainee', 'Trainee .NET');
  r = await pedir(p, 'POST', 'cv/maestro', { campos: { md: NUEVO.replace(/\n/g, '\r\n') } });
  iguales('guardar el CV: queda el nuevo', p.leer('cv_maestro.md'), NUEVO);
  iguales('guardar el CV: y el anterior en historial_cv', p.leer(r.json.respaldo.replace(/\\/g, '/')), ANA);
  r = await pedir(p, 'POST', 'cv/maestro', { campos: { md: 'sin nombre ni secciones' } });
  iguales(
    'guardar el CV: uno que no se entiende no pisa nada',
    [r.json.paso, p.leer('cv_maestro.md') === NUEVO],
    ['Validar CV nuevo', true],
  );
  r = await pedir(p, 'POST', 'cv/maestro', { campos: { md: '\ufeff' + NUEVO } });
  iguales('guardar un CV pegado con BOM: se guarda sin la marca', [r.json.ok, p.leer('cv_maestro.md')], [true, NUEVO]);
  fs.rmSync(p.ruta('cv_maestro.md'));
  r = await pedir(p, 'POST', 'cv/maestro', { campos: { md: NUEVO } });
  iguales('guardar el CV por primera vez: no hay respaldo', r.json, { ok: true, respaldo: '' });

  // Si no se puede generar el PDF, la página recibe el motivo
  const python = p.leer('python_path.txt');
  p.escribir('python_path.txt', '"C:\\no existe\\python.exe"');
  r = await procesar({ modo: 'convertir' });
  iguales('error: falla el PDF', falla(r).slice(0, 3), [500, false, 'Generar PDF y DOCX']);
  p.escribir('python_path.txt', python);

  iguales(
    'las pruebas pasan por todos los nodos del flow',
    p.flow.nodes.map(n => n.name).filter(n => !recorridos.has(n)),
    [],
  );
}

(async () => {
  try {
    await sinComandos();
    if (WINDOWS) await conComandos();
    else console.log('--    los flujos que corren comandos son de Windows: los salteo');
  } finally {
    p.borrar();
  }
  fin();
})();
