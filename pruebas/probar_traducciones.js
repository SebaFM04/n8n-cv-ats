// Prueba las traducciones sin navegador ni n8n: que español e inglés estén completos, que el código no use claves que faltan ni sobren textos,
// que un archivo mal hecho o malicioso se rechace y que cada mensaje salga en el idioma pedido.
// Uso: node pruebas/probar_traducciones.js      (la página se recorre en pruebas/navegadores/traducciones.js)
process.env.CV_IDIOMA = 'es'; // los mensajes de idiomas.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const Textos = require('../scripts/textos.js');
const { catalogos, textosDe } = require('../scripts/textos_node.js');
const { revisar, locales, clavesDe, PLURALES } = require('../scripts/idiomas.js');
const { leerPagina } = require('../scripts/pagina.js');
const { armado, correrNodo, RAIZ } = require('./correr_nodo.js');

let fallas = 0;
const ver = (nombre, ok, detalle = '') => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${String(detalle).slice(0, 900)}`}`);
  if (!ok) fallas++;
};
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\r\n/g, '\n');
const { es, en } = catalogos();

(async () => {
  // 1) Los dos idiomas propios, completos y prolijos
  for (const c of ['es', 'en']) {
    const r = revisar(c, leer(`idiomas/${c}.json`));
    ver(
      `${c}: completo y sin errores`,
      !r.errores.length && !r.avisos.length && !r.faltan.length,
      [...r.errores, ...r.avisos, ...r.faltan].join(' | '),
    );
    const largos = Object.entries({ es, en }[c])
      .filter(([, v]) => v.includes('\u2014'))
      .map(([k]) => k);
    ver(`${c}: sin guiones largos`, !largos.length, largos);
  }

  // 2) Claves que faltan o sobran
  const de = (dir, re) =>
    fs
      .readdirSync(path.join(RAIZ, dir))
      .filter(f => re.test(f))
      .map(f => `${dir}/${f}`);
  const fuentes = [
    ...de('web', /\.(html|js)$/),
    'demo/plantilla.html',
    'demo/armar.js',
    'instalar.ps1',
    'actualizar.ps1',
    'iniciar_n8n.bat',
    'convertir_md.bat',
    'scripts/navegador/abrir.bat',
    ...de('fuente_workflow', /\.(js|py)$/),
    ...de('scripts', /\.(js|py|ps1)$/),
  ].filter(f => fs.existsSync(path.join(RAIZ, f))); // la demo no va en el zip
  const claves = Object.keys(es).filter(k => !k.startsWith('_'));
  const existe = k => claves.some(x => x.replace(PLURALES, '') === k);
  const usadas = new Set();
  const faltan = [];
  for (const f of fuentes) {
    const s = leer(f);
    for (const k of clavesDe(s, claves)) usadas.add(k);
    const pedidas = [
      ...s.matchAll(/(?:\b(?:T|TH|T\.html|t|mensaje|textosDe\([^()]*\)|deVentana\(\))\(|\bT )\s*['"]([a-z_]+\.[\w.-]+)['"]/g),
      ...s.matchAll(/data-t(?:-[a-z-]+)?="([^"$]+)"/g),
      ...s.matchAll(/textos_node\.js" (ventana\.\w+)/g),
      ...s.matchAll(/'(tips\.\w+)'/g),
    ].map(m => m[1]);
    for (const k of pedidas) {
      if (existe(k)) usadas.add(k);
      else faltan.push(`${f}: ${k}`);
    }
  }
  const ext =
    leer('extension/panel.html') +
    leer('extension/panel.js') +
    leer('extension/fondo.js') +
    leer('extension/manifest.json').replace(/__MSG_(\w+)__/g, "'$1'");
  for (const k of claves.filter(x => x.startsWith('extension.'))) if (new RegExp(`['"]${k.slice(10)}['"]`).test(ext)) usadas.add(k);
  for (const m of [
    ...ext.matchAll(/data-t="(\w+)"/g),
    ...ext.matchAll(/\bt\('(\w+)'\)/g),
    ...ext.matchAll(/avisar\('(\w+)'/g),
    ...ext.matchAll(/texto: '(\w+)'/g),
    ...ext.matchAll(/alFallar: \['(\w+)'/g),
    ...leer('extension/manifest.json').matchAll(/__MSG_(\w+)__/g),
  ])
    if (!es[`extension.${m[1]}`]) faltan.push(`extension: ${m[1]}`);
  ver('todas las claves que usa el código existen', !faltan.length, faltan.join(', '));
  const sobran = claves.filter(k => !usadas.has(k) && ![...usadas].some(u => u.replace(PLURALES, '') === k.replace(PLURALES, '')));
  ver('no hay textos que nadie usa', !sobran.length, sobran.join(', '));
  // Cada nodo lleva solo sus textos: que no le falte ninguno de los que pide
  const incompletos = [];
  for (const n of armado().nodes) {
    const c = n.parameters.jsCode || '';
    const m = c.match(/^const CATALOGOS = (.*);$/m);
    if (!m && /\bT\('/.test(c)) incompletos.push(`${n.name}: sin textos`);
    if (m) {
      const mios = JSON.parse(m[1]);
      for (const p of c.replace(m[0], '').matchAll(/\bT\('([\w.]+)'/g))
        if (!mios.es[p[1]] && !mios.es[`${p[1]}#other`]) incompletos.push(`${n.name}: ${p[1]}`);
    }
  }
  ver('cada nodo del flujo tiene sus textos', !incompletos.length, incompletos.join(', '));

  // 3) Sin textos en español sueltos en lo que se muestra
  const sueltos = [];
  for (const f of [
    'extension/panel.js',
    'extension/fondo.js',
    'extension/panel.html',
    ...de('fuente_workflow', /^(0[1-3]|0[5-9]|[12]\d)_.*\.js$/),
  ])
    for (const [i, l] of leer(f).split('\n').entries()) {
      const x = l.replace(/(^|\s)\/\/.*$/, '').replace(/<!--.*?-->|\/\*.*?\*\//g, '');
      if (/(['"`>])[^'"`]*[áéíóúñ¿][^'"`]*\1?/.test(x) && !/\/.*[áéíóúñ].*\/[gimu]*/.test(x) && !/\$\('[^']*'\)/.test(x))
        sueltos.push(`${f}:${i + 1} ${x.trim().slice(0, 90)}`);
    }
  ver('no quedan textos en español en los nodos ni en la extensión', !sueltos.length, sueltos.join('\n'));

  // 4) Lo que manda otra persona
  const con = cambios => JSON.stringify({ _idioma: 'Português', ...cambios });
  const errores = cambios => revisar('pt', con(cambios)).errores.join(' | ');
  const k = 'control.no_esta';
  ver(
    'uno a medio traducir se acepta y dice cuánto falta',
    (r => !r.errores.length && r.hechos === 1 && r.faltan.length === r.total - 1)(
      revisar('pt', con({ [k]: 'Não está no seu CV: {palabras}' })),
    ),
  );
  ver(
    'los que siguen en inglés cuentan como pendientes',
    revisar('pt', JSON.stringify({ ...en, _idioma: 'Português' })).iguales.length > 300,
  );
  for (const [que, c, re] of [
    ['le falta lo que se completa solo', { [k]: 'Não está' }, /falta \{palabras\}/],
    ['inventa una llave', { [k]: '{palabras} {otra}' }, /\{otra\}/],
    ['trae HTML', { [k]: '<b>{palabras}</b>' }, /HTML/],
    ['trae un script', { [k]: '{palabras}<script>alert(1)</script>' }, /HTML/],
    ['trae otra dirección', { [k]: '{palabras} https://malo.com' }, /dirección/],
    ['cambia a dónde va un enlace', { [Object.keys(es).find(x => /\]\(#/.test(es[x]))]: '[x](#otra)' }, /enlaces/],
    ['un ** sin cerrar', { [k]: '**{palabras}' }, /sin cerrar/],
    ['texto que no es texto', { [k]: 3 }, /comillas/],
    ['caracteres que dan vuelta el texto', { [k]: '{palabras}\u202e' }, /invisible/],
  ])
    ver(`se rechaza: ${que}`, re.test(errores(c)), errores(c));
  ver(
    'un archivo con una coma de menos explica dónde mirar',
    /no se puede leer/.test(revisar('pt', '{\n "a": "b"\n "c": "d"\n}').errores.join()),
  );
  ver(
    'claves que ya no existen: avisa y no frena',
    (r => !r.errores.length && /no usa: vieja\.clave/.test(r.avisos.join()))(revisar('pt', con({ 'vieja.clave': 'x' }))),
  );
  const T = Textos.crear(
    {
      es,
      en,
      pt: {
        'x.dias#one': 'há um dia',
        'x.dias#other': 'há {n} dias',
        'x.html': '<img src=x onerror=1> **{a}** [y](#mi-cv) [z](javascript:1)',
      },
    },
    'pt',
  );
  ver('singular y plural', T('x.dias', { n: 1 }) === 'há um dia' && T('x.dias', { n: 3 }) === 'há 3 dias');
  ver(
    'en la página nunca es HTML',
    T.html('x.html', { a: '<b>' }) === '&lt;img src=x onerror=1&gt; <b>&lt;b&gt;</b> <a href="#mi-cv">y</a> [z](javascript:1)',
    T.html('x.html', { a: '<b>' }),
  );
  ver(
    'lo que falta sale en inglés',
    T('menu.mi_cv') === en['menu.mi_cv'] &&
      textosDe('xx')('menu.mi_cv') === en['menu.mi_cv'] &&
      textosDe('../../x')('menu.mi_cv') === es['menu.mi_cv'],
  );

  // 5) Cada parte contesta en el idioma pedido
  const enIngles = s => /[a-z]/i.test(s) && !/[áéíóúñ¿]|\b(el|la|que|con|para|oferta|archivo)\b/i.test(s);
  const error = async (nodo, o) => {
    try {
      await correrNodo(nodo, o);
      return '';
    } catch (e) {
      return e.message;
    }
  };
  const token = leer('token_local.txt').trim();
  const pedido = (lang, body) => ({ json: { query: { t: token, lang }, body } });
  ver(
    'nodos: con lang=en contestan en inglés',
    (await error('Obtener entradas', pedido('en', { modo: 'adaptar' }))) === en['error.falta_oferta'],
  );
  ver(
    'nodos: sin lang, en español',
    (await error('Obtener entradas', pedido(undefined, { modo: 'adaptar' }))) === es['error.falta_oferta'],
  );
  ver(
    'nodos: un lang raro no rompe nada',
    (await error('Obtener entradas', pedido('../x', { modo: 'adaptar' }))) === en['error.falta_oferta'],
  );
  const tema = await correrNodo('Validar tema', pedido('en', { tema: 'claro', idioma: 'pt-BR' }));
  ver(
    'el idioma elegido se guarda con el tema',
    tema.binary.data.texto.replace(/\s/g, '') === '{"tema":"claro","idioma":"pt-BR"}',
    tema.binary.data.texto,
  );
  ver(
    'un idioma inventado no se guarda',
    /Invalid language/.test(await error('Validar tema', pedido('en', { tema: 'claro', idioma: '../../x' }))),
  );
  const pagina = await correrNodo('Preparar página', {
    binarios: { data: { fileName: 'index.html', texto: leer('web/index.html') } },
    nodos: { 'Página web': { headers: { host: 'localhost:5678' } } },
    extra: [
      ...fs
        .readdirSync(path.join(RAIZ, 'web'))
        .filter(x => x !== 'index.html')
        .map(x => [x, leer(`web/${x}`)]),
      ['textos.js', leer('scripts/textos.js')],
      ['es.json', leer('idiomas/es.json')],
      ['pt.json', con({ [k]: "</script> $& $' {palabras}" })],
      ['fr.json', '{ roto'],
      ['preferencias.json', '{"tema":"oscuro","idioma":"pt"}'],
    ].map(([fileName, texto]) => ({ binarios: { data: { fileName, texto } } })),
  });
  const html = pagina.binary.data.texto;
  const puestos = JSON.parse(html.match(/^const CATALOGOS = (.*);$/m)[1]);
  ver(
    'la página lleva los idiomas y el elegido; uno roto se saltea',
    Object.keys(puestos).join() === 'es,pt' &&
      /data-idioma="pt"/.test(html) &&
      /data-tema="oscuro"/.test(html) &&
      !/__[A-Z_]+__|__WEB_/.test(html),
  );
  ver(
    'un texto no puede cerrar el script ni alterar la página',
    puestos.pt[k] === "</script> $& $' {palabras}" &&
      (html.match(/<\/script>/g) || []).length === (leerPagina().match(/<\/script>/g) || []).length,
  );
  const correr = (...a) => {
    const r = spawnSync(process.execPath, a, { cwd: RAIZ, encoding: 'utf8' });
    return r.stdout + r.stderr;
  };
  ver(
    'descarga de ofertas',
    /The job posting URL/.test(correr('scripts/descargar_pagina.js', Buffer.from('ftp://x').toString('base64'), '--idioma', 'en')),
  );
  ver('Claude Code', /couldn't read the request/.test(correr('scripts/claude_code.js', 'no_existe.json', '--idioma', 'en')));
  const py = fs.existsSync(path.join(RAIZ, 'python_path.txt'))
    ? leer('python_path.txt').trim().replace(/"/g, '')
    : process.platform === 'win32'
      ? 'python'
      : 'python3';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-trad-'));
  try {
    fs.writeFileSync(path.join(tmp, 'a.docx'), 'no es un zip');
    fs.writeFileSync(path.join(tmp, 'b.txt'), '');
    fs.writeFileSync(path.join(tmp, 'c.txt'), 'hola mundo');
    const imp = f => {
      const j = JSON.parse(
        spawnSync(py, [path.join(RAIZ, 'scripts/importar_cv.py'), path.join(tmp, f), '--idioma', 'en'], {
          encoding: 'utf8',
          env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        }).stdout,
      );
      return j.message || j.avisos.join(' ');
    };
    ver(
      'importar un CV',
      ['a.docx', 'b.txt', 'c.txt'].every(f => enIngles(imp(f))),
      ['a.docx', 'b.txt', 'c.txt'].map(imp).join(' | '),
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // 6) Extensión y conectar.bat
  const viejos = Object.entries(locales())
    .filter(([c]) => ['es', 'en'].includes(c))
    .filter(
      ([c, t]) =>
        !fs.existsSync(path.join(RAIZ, `extension/_locales/${c}/messages.json`)) || leer(`extension/_locales/${c}/messages.json`) !== t,
    )
    .map(([c]) => c);
  ver('extension/_locales está al día (si no: node scripts/idiomas.js generar)', !viejos.length, viejos);
  const largo = Object.entries({ es, en })
    .filter(
      ([, t]) => t['extension.descripcion'].length > 132 || t['extension.nombre'].length > 45 || t['extension.nombre_corto'].length > 25,
    )
    .map(([c]) => c);
  ver('nombre y descripción entran en lo que permiten los navegadores', !largo.length, largo);
  const bat = leer('scripts/navegador/conectar.bat').split(') else (');
  const puestas = s =>
    [...s.matchAll(/set "(T_\w+)=/g)]
      .map(m => m[1])
      .sort()
      .join();
  ver(
    'conectar.bat trae los mismos textos en los dos idiomas',
    bat.length === 2 &&
      puestas(bat[0]) === puestas(bat[1]) &&
      puestas(bat[0])
        .split(',')
        .every(v => bat[1].includes(`%${v}%`) || bat[1].includes(`$env:${v}`)),
  );

  console.log(fallas ? `\n${fallas} falla(s)` : '\nTodo OK');
  process.exit(fallas ? 1 : 0);
})();
