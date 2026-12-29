// Prueba lo que lee la extensión (extension/extraer.js) en páginas inventadas, dentro de un Chrome o Edge sin ventana y sin internet:
// qué oferta elige, cuándo prefiere no adivinar y que no salgan datos personales. También revisa los permisos del manifest y, si están
// las páginas reales de pruebas\ats, que las señales den el mismo ATS que la página entera. Además compara lo que lee de cada oferta con
// lo que lee el programa (03_ats.js): los dos entienden los datos estructurados (JobPosting) por su cuenta.
// Uso: node pruebas/probar_extension.js   (CV_NAVEGADOR=ruta para usar otro navegador)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { detectarAts } = require('../scripts/ats_detector.js');
const { empaquetar } = require('../scripts/empaquetar_extension.js');

const RAIZ = path.join(__dirname, '..');
let fallas = 0;
let casos = 0;
const ver = (nombre, ok, detalle = '') => {
  casos++;
  if (!ok) fallas++;
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${String(detalle).slice(0, 400)}`}`);
};

// ---------- Manifest: los permisos que se prometen en el README, ni uno más
const manifest = JSON.parse(fs.readFileSync(path.join(RAIZ, 'extension', 'manifest.json'), 'utf8'));
const web = fs.readFileSync(path.join(RAIZ, 'web', 'index.html'), 'utf8');
ver(
  'pide solo los permisos acordados',
  manifest.permissions.join() === 'activeTab,scripting,contextMenus,sidePanel' &&
    !manifest.host_permissions &&
    !manifest.optional_host_permissions &&
    !manifest.content_scripts &&
    !manifest.web_accessible_resources &&
    !manifest.externally_connectable,
  JSON.stringify(manifest.permissions),
);
const id = [...require('crypto').createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest().subarray(0, 16)]
  .map(b => String.fromCharCode(97 + (b >> 4), 97 + (b & 15)))
  .join('');
ver('abrir el programa es un permiso opcional: se pide al tocar el botón', manifest.optional_permissions.join() === 'nativeMessaging');
ver('la página acepta el ID que sale de la clave del manifest', web.includes(`EXTENSION_ID = '${id}'`), id);
ver('la página conoce la versión de la extensión', web.includes(`EXTENSION_ACTUAL = '${manifest.version}'`), manifest.version);
const zorro = empaquetar().manifest;
ver(
  'Firefox: sin claves de Chromium y con su ID',
  !zorro.key &&
    !zorro.side_panel &&
    !zorro.permissions.includes('sidePanel') &&
    !!zorro.sidebar_action &&
    /@/.test(zorro.browser_specific_settings.gecko.id) &&
    zorro.version === manifest.version,
);

// Quien ya la instaló sigue preguntando en la dirección de su versión: si esta cambia, se queda sin actualizaciones
ver(
  'Firefox: la dirección de actualización es la de siempre',
  zorro.browser_specific_settings.gecko.update_url === 'https://sebafm04.github.io/n8n-cv-ats/extension/updates.json' &&
    zorro.browser_specific_settings.gecko.id === 'cv-postulaciones@sebafm04.github.io' &&
    !manifest.update_url,
  zorro.browser_specific_settings.gecko.update_url,
);

// ---------- Páginas inventadas
const REQ =
  'Buscamos una persona para desarrollar en C# y .NET. Vas a trabajar con SQL Server, APIs REST y Git, junto a un equipo de cinco personas. ';
const largo = REQ.repeat(6);
const jp = (title, description = `<p>${largo}</p><ul><li>Inglés intermedio</li></ul>`) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'JobPosting', title, description, hiringOrganization: { '@type': 'Organization', name: 'Acme SA' } })}</script>`;
// Lo que puede haber en una página con la sesión iniciada: nada de esto tiene que salir
const PRIVADO = `<header><nav><a href="https://empleos.com/perfil/PRIVADO-usuario">PRIVADO Nombre Apellido</a></nav></header>
  <div class="user-menu">PRIVADO Nombre</div><aside>PRIVADO Conocés a Persona</aside><div class="messaging-panel">PRIVADO mensaje</div>
  <form><input name="csrf" value="PRIVADO-token"><textarea>PRIVADO borrador</textarea></form><div hidden>PRIVADO oculto</div><div style="display:none">PRIVADO sin mostrar</div>
  <script>window.sesion = { token: 'PRIVADO-token', api: 'https://api.empleos.com/PRIVADO/ruta?x=PRIVADO' };</script><!-- PRIVADO comentario -->
  <img src="https://fotos.com/a.jpg?u=PRIVADO"><a href="https://otro.com/PRIVADO?m=PRIVADO@mail.com">otro</a>`;
const pagina = (cuerpo, titulo = 'Empleos', cabeza = '') =>
  `<!doctype html><html><head><title>${titulo}</title>${cabeza}</head><body>${PRIVADO}${cuerpo}</body></html>`;
const lista = Array.from(
  { length: 15 },
  (_, i) => `<li><a href="/empleo/${i}">OTRA_OFERTA ${i} para una empresa importante del rubro</a></li>`,
).join('');

const CASOS = {
  datos: {
    html: pagina('<main><h1>Desarrollador .NET Jr</h1><p>x</p></main>', 'Empleos', jp('Desarrollador .NET Jr')),
    url: 'https://empleos.com/oferta/7?utm_source=x&id=7&token=PRIVADO#PRIVADO',
  },
  datosEscapados: {
    html: pagina('<h1>Analista</h1>', 'x', jp('Analista', `&lt;p&gt;${largo}&lt;/p&gt;&lt;img src=x onerror=alert(1)&gt;`)),
  },
  viejos: {
    html: pagina(
      `<main><h1>Analista Funcional</h1><div>${largo.replace(/C#/g, 'procesos')}</div></main>`,
      'Analista Funcional',
      jp('Vendedor de autos', `<p>OFERTA_VIEJA ${largo}</p>`),
    ),
  },
  varios: { html: pagina(`<h1>Empleos de sistemas</h1><ul>${lista}</ul>`, 'Empleos', jp('Dev A') + jp('Dev B')) },
  listado: { html: pagina(`<main><h1>Empleos de sistemas</h1><ul>${lista}</ul></main>`) },
  listadoConPanel: {
    html: pagina(`<main><h1>Empleos</h1><ul>${lista}</ul><section><h2>Desarrollador</h2><p>${largo}</p></section></main>`),
  },
  simple: {
    html: pagina(
      `<main><header><h1>Desarrollador Backend</h1></header><section><p>${largo}</p><ul><li>Git</li><li>Docker</li></ul></section></main>`,
    ),
  },
  seleccion: {
    html: pagina(`<main><h1>Desarrollador</h1><p>${largo}</p></main>`, 'x', jp('Desarrollador')),
    seleccion: `Lo que elegí. ${REQ}`,
  },
  corta: { html: pagina(`<main><h1>Desarrollador</h1><p>${largo}</p></main>`), seleccion: 'dos palabras' },
  linkedin: {
    html: pagina(`<main><h1>Desarrollador</h1><p>${largo}</p></main>`, 'x', jp('Desarrollador')),
    url: 'https://www.linkedin.com/jobs/search/?currentJobId=4212809043&refId=PRIVADO',
  },
  linkedinSeleccion: {
    html: pagina(`<main><h1>Desarrollador</h1><p>${largo}</p></main>`, 'x', jp('Desarrollador')),
    url: 'https://ar.linkedin.com/jobs/search/?currentJobId=4212809043&refId=PRIVADO',
    seleccion: REQ,
  },
  linkedinFalso: { html: pagina('<h1>Desarrollador</h1>', 'x', jp('Desarrollador')), url: 'https://linkedin.com.ejemplo.net/x' },
  indeed: {
    html: pagina(
      `<h1>Empleos</h1><ul>${lista}</ul><h2 data-testid="jobsearch-JobInfoHeader-title">Dev Jr - job post</h2><div data-testid="inlineHeader-companyName">Acme</div><div id="jobDescriptionText">${largo}</div>`,
    ),
    url: 'https://ar.indeed.com/jobs?q=dev&vjk=0123456789abcdef&from=PRIVADO',
  },
  indeedSinPanel: { html: pagina(`<h1>Empleos</h1><ul>${lista}</ul>`), url: 'https://ar.indeed.com/jobs?q=dev' },
  sombra: {
    html: pagina(
      `<main><h1>Desarrollador</h1><div id="host"><template shadowrootmode="open"><p>EN_COMPONENTE ${largo}</p></template></div></main>`,
    ),
  },
  microdatos: {
    html: pagina(`<div itemscope itemtype="http://schema.org/JobPosting"><h1 itemprop="title">Dev Java</h1><div itemprop="hiringOrganization"><img itemprop="logo"><b itemprop="name">Acme SA</b></div>
    <ul>${lista}</ul><div itemprop="description"><p>${largo}</p><p itemprop="skills">PARTE_REPETIDA</p></div><div itemprop="qualifications">Inglés</div></div>`),
  },
  greenhouse: {
    html: pagina(
      `<h1>Dev</h1><a class="btn" href="https://boards.greenhouse.io/acme/jobs/123?gh_jid=123&gh_src=PRIVADO&email=PRIVADO">Postularme</a><iframe src="https://boards.greenhouse.io/embed/job_app?token=PRIVADO"></iframe>`,
      'x',
      jp('Dev'),
    ),
  },
};
// Las formas en que las páginas escriben los datos de la oferta. Acá la extensión y el programa tienen que leer lo mismo
const oferta = { '@type': 'JobPosting', title: 'Dev Jr', description: `<p>${largo}</p>`, hiringOrganization: { name: 'Acme SA' } };
const conDatos = datos => ({
  html: pagina('<h1>Dev Jr</h1>', 'Dev Jr', `<script type="application/ld+json">${JSON.stringify(datos)}</script>`),
});
const FORMAS = {
  suelta: conDatos(oferta),
  'en una lista': conDatos([{ '@type': 'WebSite', name: 'x' }, oferta]),
  'en @graph': conDatos({ '@graph': [{ '@type': 'WebSite', name: 'x' }, oferta] }),
  'con varios tipos': conDatos({ ...oferta, '@type': ['JobPosting', 'Thing'] }),
  'con el HTML escapado': conDatos({ ...oferta, description: `&lt;p&gt;${largo}&lt;/p&gt;` }),
  'con símbolos en el puesto': {
    html: pagina(
      '<h1>Dev &amp; QA</h1>',
      'Dev &amp; QA',
      `<script type="application/ld+json">${JSON.stringify({ ...oferta, title: 'Dev &amp; QA' })}</script>`,
    ),
  },
  'con la empresa como texto': conDatos({ ...oferta, hiringOrganization: 'Acme SA' }),
  'en mainEntity': conDatos({ '@type': 'WebPage', mainEntity: oferta }),
  'en @graph dentro de una lista': conDatos([{ '@graph': [oferta] }]),
};
// Páginas reales, si están (no se suben a git): solo para comparar la detección
const dirAts = path.join(__dirname, 'ats');
const urls = Object.fromEntries(
  fs
    .readFileSync(path.join(dirAts, 'urls.tsv'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map(l => l.split('\t')),
);
const reales = {};
for (const [k, u] of Object.entries(urls)) {
  const f = k === 'teamtailor' ? path.join(__dirname, 'oferta.html') : path.join(dirAts, `${k}.html`);
  if (/^https?:/.test(u) && !/linkedin\.com/.test(u) && fs.existsSync(f)) reales[k] = { html: fs.readFileSync(f, 'utf8'), url: u };
}

function navegador() {
  const candidatos = [
    process.env.CV_NAVEGADOR,
    ...['ProgramFiles', 'ProgramFiles(x86)'].flatMap(v =>
      ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe'].map(r =>
        path.join(process.env[v] || 'C:\\', r),
      ),
    ),
    ...(process.env.PATH || '')
      .split(path.delimiter)
      .flatMap(d => ['google-chrome', 'chromium', 'microsoft-edge'].map(n => path.join(d, n))),
  ];
  return candidatos.find(c => c && fs.existsSync(c));
}

// Cada caso va en un iframe sin scripts: se lee como la vería la extensión, pero nada de la página se ejecuta
function leerTodas(todas) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-ext-'));
  try {
    const codigo = fs.readFileSync(path.join(RAIZ, 'extension', 'extraer.js'), 'utf8');
    fs.writeFileSync(path.join(dir, 'casos.js'), `const CASOS = ${JSON.stringify(todas)}; const CODIGO = ${JSON.stringify(codigo)};`);
    fs.writeFileSync(
      path.join(dir, 'i.html'),
      `<!doctype html><meta charset="utf-8"><pre id="r"></pre><script src="casos.js"></script><script>
(async () => { const out = {};
  for (const [k, c] of Object.entries(CASOS)) {
    const f = document.createElement('iframe'); f.sandbox = 'allow-same-origin'; f.style = 'width:1200px;height:800px';
    const cargo = new Promise(r => { f.onload = r; setTimeout(r, 4000); });
    f.srcdoc = c.html; document.body.append(f); await cargo;
    const antes = f.contentDocument.documentElement.outerHTML;
    globalThis.__cvPrueba = { documento: f.contentDocument, url: c.url || 'https://empleos.com/oferta/7', seleccion: c.seleccion || '' };
    try { out[k] = (0, eval)(CODIGO); } catch (e) { out[k] = { error: String(e.stack || e) }; }
    out[k].intacta = antes === f.contentDocument.documentElement.outerHTML;
    f.remove();
  }
  document.getElementById('r').textContent = 'INICIO' + btoa(unescape(encodeURIComponent(JSON.stringify(out)))) + 'FIN'; document.title = 'listo';
})();</script>`,
    );
    const r = spawnSync(
      navegador(),
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
        `--user-data-dir=${path.join(dir, 'perfil')}`,
        '--host-resolver-rules=MAP * ~NOTFOUND',
        '--virtual-time-budget=60000',
        '--dump-dom',
        `file:///${path.join(dir, 'i.html').replace(/\\/g, '/').replace(/^\//, '')}`,
      ],
      { encoding: 'utf8', maxBuffer: 100 * 1024 * 1024, timeout: 90000 },
    );
    const m = String(r.stdout).match(/INICIO([A-Za-z0-9+/=]+)FIN/);
    if (!m) throw new Error(`el navegador no devolvió nada: ${String(r.stderr || r.error).slice(-400)}`);
    return JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* el navegador puede tardar en soltar la carpeta */
    }
  }
}

// Lo que el programa entiende de la misma página, cuando la baja él o se la suben
const leerConElPrograma = async html => {
  const { correrNodo } = require('./correr_nodo.js');
  const { json } = await correrNodo('Detectar ATS y extraer oferta', {
    nodos: {
      'Obtener entradas': { proyecto: 'C:/x', html, url: 'https://empleos.com/oferta/7', modo: 'detectar' },
      'Preparar CV fuente': { fuenteTexto: 'x' },
    },
  });
  return { puesto: json.oferta.titulo, empresa: json.oferta.empresa, texto: json.oferta.descripcion };
};
// Diferencias que ya estaban. Si arreglás una, sacala de acá (la prueba te lo pide). En la primera la extensión no se anima a leer la oferta;
// en las otras el programa pierde la empresa y, en las dos últimas, también la descripción
const CONOCIDAS = new Set(['con símbolos en el puesto', 'con la empresa como texto', 'en mainEntity', 'en @graph dentro de una lista']);

async function probarPaginas() {
  if (!navegador()) {
    console.log('--    sin Chrome ni Edge: salteo la lectura de páginas');
  } else {
    const r = leerTodas({
      ...CASOS,
      ...Object.fromEntries(Object.entries(FORMAS).map(([k, v]) => [`forma_${k}`, v])),
      ...Object.fromEntries(Object.entries(reales).map(([k, v]) => [`real_${k}`, v])),
    });
    const j = k => JSON.stringify(r[k]);
    const inventadas = Object.keys(CASOS);
    ver('ninguna página da error', !Object.values(r).some(x => x.error), JSON.stringify(Object.entries(r).filter(([, x]) => x.error)));
    ver(
      'no cambia nada en la página',
      Object.values(r).every(x => x.intacta),
    );
    ver('no sale ningún dato personal', !inventadas.some(k => /PRIVADO/.test(j(k))), inventadas.filter(k => /PRIVADO/.test(j(k))).map(j));

    ver(
      'datos estructurados: puesto, empresa y texto',
      r.datos.ok &&
        r.datos.modo === 'datos' &&
        r.datos.puesto === 'Desarrollador .NET Jr' &&
        r.datos.empresa === 'Acme SA' &&
        /SQL Server/.test(r.datos.texto) &&
        /\n- Inglés intermedio/.test(r.datos.texto) &&
        !r.datos.revisar,
      j('datos'),
    );
    ver('la URL queda sin seguimiento ni sesión', r.datos.url === 'https://empleos.com/oferta/7?id=7', r.datos.url);
    ver(
      'descripción con el HTML escapado: sale el texto',
      /SQL Server/.test(r.datosEscapados.texto) && !/[<>]/.test(r.datosEscapados.texto),
      j('datosEscapados'),
    );
    ver(
      'microdatos: puesto, empresa y cada parte una sola vez',
      r.microdatos.ok &&
        r.microdatos.puesto === 'Dev Java' &&
        r.microdatos.empresa === 'Acme SA' &&
        r.microdatos.texto.split('PARTE_REPETIDA').length === 2 &&
        /Inglés/.test(r.microdatos.texto) &&
        !/OTRA_OFERTA/.test(r.microdatos.texto) &&
        !r.microdatos.revisar,
      j('microdatos'),
    );
    ver(
      'datos de otra oferta: usa lo que se ve y pide revisar',
      r.viejos.ok && r.viejos.puesto === 'Analista Funcional' && !/OFERTA_VIEJA/.test(r.viejos.texto) && r.viejos.revisar,
      j('viejos'),
    );
    for (const k of ['varios', 'listado', 'listadoConPanel', 'indeedSinPanel'])
      ver(`${k}: no adivina, pide seleccionar`, !r[k].ok && r[k].motivo === 'dudosa', j(k));
    ver(
      'página simple: título y texto, para revisar',
      r.simple.ok && r.simple.puesto === 'Desarrollador Backend' && /- Docker/.test(r.simple.texto) && r.simple.revisar,
      j('simple'),
    );
    ver(
      'lo seleccionado manda',
      r.seleccion.modo === 'seleccion' && r.seleccion.texto.startsWith('Lo que elegí') && r.seleccion.puesto === 'Desarrollador',
      j('seleccion'),
    );
    ver('una selección de dos palabras no cuenta', r.corta.modo === 'pagina', j('corta'));
    ver(
      'LinkedIn sin selección: no lee nada',
      JSON.stringify({ ...r.linkedin, intacta: undefined }) === '{"ok":false,"motivo":"linkedin"}',
      j('linkedin'),
    );
    ver(
      'LinkedIn con selección: solo ese texto y la URL',
      r.linkedinSeleccion.ok &&
        r.linkedinSeleccion.texto === REQ.trim() &&
        r.linkedinSeleccion.url === 'https://www.linkedin.com/jobs/view/4212809043' &&
        !r.linkedinSeleccion.puesto &&
        !r.linkedinSeleccion.empresa &&
        !r.linkedinSeleccion.senales.length,
      j('linkedinSeleccion'),
    );
    ver('un sitio que imita el nombre no es LinkedIn', r.linkedinFalso.ok, j('linkedinFalso'));
    ver(
      'Indeed: solo el panel de la oferta',
      r.indeed.ok &&
        r.indeed.puesto === 'Dev Jr' &&
        r.indeed.empresa === 'Acme' &&
        !/OTRA_OFERTA/.test(r.indeed.texto) &&
        r.indeed.url === 'https://ar.indeed.com/jobs?vjk=0123456789abcdef' &&
        r.indeed.revisar,
      j('indeed'),
    );
    ver('lee componentes con shadow root', /EN_COMPONENTE/.test(r.sombra.texto), j('sombra'));
    ver(
      'señales: botón e iframe del ATS, sin sus datos',
      r.greenhouse.senales.some(s => s.p && s.u === 'https://boards.greenhouse.io/acme/jobs/123?gh_jid=123&gh_src=1') &&
        r.greenhouse.senales.some(s => s.t === 'iframe' && s.u === 'https://boards.greenhouse.io/embed/job_app'),
      j('greenhouse'),
    );

    const palabras = t => t.replace(/[^\p{L}\p{N}#.]+/gu, ' ').trim();
    for (const k of Object.keys(FORMAS)) {
      const ext = r[`forma_${k}`];
      const prog = await leerConElPrograma(FORMAS[k].html);
      const distintos = ['puesto', 'empresa', 'texto'].filter(c => palabras(String(ext[c])) !== palabras(prog[c]));
      const detalle = distintos.map(c => `${c}: "${String(ext[c]).slice(0, 60)}" / "${prog[c].slice(0, 60)}"`).join(', ');
      if (CONOCIDAS.has(k)) ver(`oferta ${k}: diferencia conocida`, distintos.length > 0, 'ya coinciden: sacala de CONOCIDAS');
      else ver(`oferta ${k}: la extensión y el programa leen lo mismo`, !distintos.length, detalle);
    }

    for (const k of Object.keys(reales)) {
      const x = r[`real_${k}`];
      const { htmlDeSenales } = require('./correr_nodo.js').funcionesDe('Detectar ATS y extraer oferta', ['htmlDeSenales']);
      const completa = detectarAts({ url: reales[k].url, html: reales[k].html });
      const corta = detectarAts({ url: x.url || reales[k].url, html: htmlDeSenales(x.senales || []) });
      console.log(
        `      ${k}: ${x.ok ? `${x.modo}, ${x.texto.length} letras, "${x.puesto}" / "${x.empresa}"${x.revisar ? ', a revisar' : ''}` : `no la leyó (${x.motivo})`}`,
      );
      ver(
        `mismo ATS que con la página entera: ${k}`,
        completa.nombre === corta.nombre,
        `${completa.nombre} (${completa.confianza}) / ${corta.nombre} (${corta.confianza})`,
      );
    }
    if (!Object.keys(reales).length) console.log('--    sin las páginas reales de pruebas\\ats: salteo la comparación');
  }
}

probarPaginas().then(() => {
  console.log(fallas ? `${fallas} falla(s) de ${casos}` : `Todo OK: ${casos} casos`);
  process.exit(fallas ? 1 : 0);
});
