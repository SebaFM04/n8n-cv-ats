// Prueba la detección de ATS contra las páginas reales de pruebas\ats\.
// Uso: node pruebas\probar_ats.js        (agregá -v para ver la evidencia)
// Las páginas no se suben a git: bajalas con node pruebas\descargar_ats.js
// Sin ellas (en GitHub, por ejemplo) quedan los casos por URL y los armados a mano.
const fs = require('fs');
const path = require('path');
const { detectarAts } = require('../scripts/ats_detector.js');

const dir = path.join(__dirname, 'ats');
const urls = Object.fromEntries(
  fs
    .readFileSync(path.join(dir, 'urls.tsv'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map(l => l.split('\t'))
    .map(([k, u]) => [k, /^https?:/.test(u) ? u : '']),
);

// archivo: [nombre esperado con URL, confianza mínima con URL, nombre esperado subiendo solo el HTML]
const ESPERADO = {
  greenhouse_sitio_empresa: ['Greenhouse', 'alta', 'Greenhouse'],
  greenhouse: ['Greenhouse', 'alta', 'Greenhouse'],
  lever: ['Lever', 'alta', 'Lever'],
  ashby: ['Ashby', 'alta', 'Ashby'],
  workday: ['Workday', 'alta', 'Workday'],
  smartrecruiters: ['SmartRecruiters', 'alta', 'SmartRecruiters'],
  linkedin_externo: ['LinkedIn', 'ninguna', 'LinkedIn'],
  linkedin_sin_offsite: ['LinkedIn', 'ninguna', 'LinkedIn'],
  computrabajo: ['Computrabajo', 'ninguna', 'Computrabajo'],
  getonboard: ['Get on Board', 'ninguna', 'Get on Board'],
  teamtailor: ['Teamtailor', 'alta', 'Teamtailor'],
};
const NIVEL = { ninguna: 0, baja: 1, media: 2, alta: 3 };
const verbose = process.argv.includes('-v');

let fallas = 0;
let casos = 0;
let salteadas = 0;
for (const [archivo, [esperado, minConf, esperadoSinUrl]] of Object.entries(ESPERADO)) {
  const archivoHtml = path.join(dir, archivo + '.html');
  // Solo con la URL: urls.tsv está en git, así que esto corre siempre
  if (urls[archivo]) {
    const r = detectarAts({ url: urls[archivo], html: '' });
    const ok = r.nombre === esperado && NIVEL[r.confianza] >= NIVEL[minConf];
    casos++;
    if (!ok) fallas++;
    console.log(
      `${ok ? 'OK  ' : 'FALLA'} ${archivo.padEnd(25)} solo URL  -> ${r.nombre} (confianza ${r.confianza})${ok ? '' : `  esperaba ${esperado} >= ${minConf}`}`,
    );
  }
  if (!fs.existsSync(archivoHtml)) {
    salteadas++;
    console.log(`--    ${archivo.padEnd(25)} falta la página (node pruebas\\descargar_ats.js)`);
    continue;
  }
  const html = fs.readFileSync(archivoHtml, 'utf8');
  for (const [modo, url, esp, min] of [
    ['con URL', urls[archivo] || '', esperado, minConf],
    ['solo HTML', '', esperadoSinUrl, 'ninguna'],
  ]) {
    const r = detectarAts({ url, html });
    const ok = r.nombre === esp && NIVEL[r.confianza] >= NIVEL[min];
    casos++;
    if (!ok) fallas++;
    console.log(
      `${ok ? 'OK  ' : 'FALLA'} ${archivo.padEnd(25)} ${modo.padEnd(9)} -> ${r.nombre} (${r.tipo}, confianza ${r.confianza}, ${r.puntaje} pts)` +
        (ok ? '' : `  esperaba ${esp} >= ${min}`) +
        (r.otros.length ? `  otros: ${r.otros.map(o => `${o.nombre} ${o.puntaje}`).join(', ')}` : ''),
    );
    if (verbose || !ok) {
      for (const e of r.evidencia) console.log('        · ' + e);
      for (const a of r.avisos) console.log('        ! ' + a);
      if (r.enlacePostulacion) console.log('        > postulación: ' + r.enlacePostulacion);
    }
  }
}
// Casos armados a mano: trampas que antes daban falsos positivos y el seguimiento del botón "Postularme"
const { detectarSiguiendoEnlace } = require('../scripts/ats_detector.js');
const pagina = cuerpo => `<html><head><title>Oferta</title></head><body>${cuerpo}</body></html>`;
const leverHtml = fs.existsSync(path.join(dir, 'lever.html'))
  ? fs.readFileSync(path.join(dir, 'lever.html'), 'utf8')
  : '<html><head><meta property="og:url" content="https://jobs.lever.co/empresa/123"></head></html>';
const SINTETICOS = [
  [
    'compartir en LinkedIn y pixel licdn',
    'https://empresa.com.ar/empleos/dev',
    pagina(
      '<a href="https://www.linkedin.com/sharing/share-offsite/?url=x">Compartir</a><script src="https://snap.licdn.com/li.lms-analytics/insight.min.js"></script>',
    ),
    'No identificado',
  ],
  [
    '"Workday" mencionado en el texto',
    'https://empresa.com.ar/empleos/dev',
    pagina('<p>Experiencia con Workday y Taleo como usuario de RR.HH.</p><a href="https://workday.com">Workday</a>'),
    'No identificado',
  ],
  [
    'sitio de la empresa con botón a Greenhouse',
    'https://empresa.com.ar/empleos/dev',
    pagina('<a class="btn" href="https://boards.greenhouse.io/empresa/jobs/123">Postularme</a>'),
    'Greenhouse',
    'alta',
  ],
  [
    'botón a sitio desconocido que es Lever (se sigue)',
    'https://empresa.com.ar/empleos/dev',
    pagina('<a href="https://careers.empresa.com/apply/123">Apply now</a>'),
    'Lever',
    'alta',
    async u => (u.includes('careers.empresa.com') ? leverHtml : ''),
  ],
  [
    'Teamtailor en el dominio de la empresa',
    'https://careers.empresa.com/jobs/123',
    pagina(
      '<script src="https://scripts.teamtailor-cdn.com/packs/careersite.js"></script><a href="https://empresa.teamtailor.com/jobs/123/applications/new">Apply for this job</a>',
    ),
    'Teamtailor',
    'alta',
  ],
  [
    'botón que no se puede abrir',
    'https://empresa.com.ar/empleos/dev',
    pagina('<a href="https://careers.empresa.com/apply/123">Postulate</a>'),
    'No identificado',
    'ninguna',
    async () => {
      throw new Error('timeout');
    },
  ],
];
(async () => {
  for (const [desc, url, html, esp, min = 'ninguna', descargar] of SINTETICOS) {
    const r = await detectarSiguiendoEnlace({ url, html }, descargar || (async () => ''));
    const ok = r.nombre === esp && NIVEL[r.confianza] >= NIVEL[min];
    casos++;
    if (!ok) fallas++;
    console.log(
      `${ok ? 'OK  ' : 'FALLA'} [sintético] ${desc} -> ${r.nombre} (confianza ${r.confianza})${ok ? '' : `  esperaba ${esp} >= ${min}`}`,
    );
    if (verbose || !ok) {
      for (const e of r.evidencia) console.log('        · ' + e);
      for (const a of r.avisos) console.log('        ! ' + a);
    }
  }
  // ATS que no está en la lista: candidatos para agregarlo, y la lista propia del usuario (ats_propios.json)
  const chequear = (desc, ok, detalle) => {
    casos++;
    if (!ok) fallas++;
    console.log(`${ok ? 'OK  ' : 'FALLA'} [lista propia] ${desc}${ok ? '' : `  ${detalle}`}`);
  };
  const desconocida = pagina(
    '<link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet">' +
      '<script src="https://www.googletagmanager.com/gtag/js"></script><form action="https://api.ejemplo-ats.io/apply/123"><button>Enviar</button></form>',
  );
  const urlDesconocida = 'https://jobs.ejemplo-ats.io/empresa/oferta/1';
  let r = detectarAts({ url: urlDesconocida, html: desconocida });
  chequear('ATS desconocido da "No identificado"', r.nombre === 'No identificado', r.nombre);
  chequear(
    'propone el dominio como candidato',
    r.candidatos.some(c => c.dominio === 'ejemplo-ats.io'),
    JSON.stringify(r.candidatos),
  );
  chequear('no propone CDNs ni analítica', !r.candidatos.some(c => /google/.test(c.dominio)), JSON.stringify(r.candidatos));
  const propios = [{ nombre: 'Ejemplo ATS', dominios: ['ejemplo-ats.io'] }];
  r = detectarAts({ url: urlDesconocida, html: desconocida, propios });
  chequear(
    'con la lista propia lo reconoce',
    r.nombre === 'Ejemplo ATS' && r.confianza === 'alta' && r.propio,
    `${r.nombre} ${r.confianza} propio=${r.propio}`,
  );
  chequear('un ATS reconocido no trae candidatos', r.candidatos.length === 0, JSON.stringify(r.candidatos));
  r = detectarAts({ url: 'https://jobs.orbioai.co/sites/ypf/analista/0eb865e6', html: '' });
  chequear('Orbio AI está en la lista', r.nombre === 'Orbio AI', r.nombre);
  r = detectarAts({
    url: 'https://www.universia.net/ar/empleo/6236d32c/desarrollador-junior.html',
    html: '<script src="https://cdn1.adoberesources.net/x.js"></script>',
  });
  chequear('Universia es un portal', r.nombre === 'Universia' && r.tipo === 'portal', `${r.nombre} ${r.tipo}`);
  r = detectarAts({ url: urlDesconocida, html: '<script src="https://cdn1.adoberesources.net/x.js"></script>' });
  chequear('Adobe no aparece como candidato', !r.candidatos.some(c => /adobe/.test(c.dominio)), JSON.stringify(r.candidatos));
  r = detectarAts({ url: urlDesconocida, html: desconocida, propios: [{ nombre: 'Roto' }, null, 'x'] });
  chequear('una lista propia mal armada no rompe nada', r.nombre === 'No identificado', r.nombre);

  // El botón "Postularme" de una oferta puede apuntar a cualquier lado: a la red local no se va nunca
  const abiertos = [];
  const seguir = href =>
    detectarSiguiendoEnlace({ url: 'https://ejemplo.com/empleo', html: `<a href="${href}">Postularme</a>` }, async u => {
      abiertos.push(u);
      return '';
    });
  for (const malo of [
    'http://127.0.0.1:5678/webhook/cv',
    'http://localhost/x',
    'http://192.168.0.1/reboot',
    'http://2130706433/',
    'http://0x7f.1/',
    'http://[::1]/',
    'http://router/',
    'http://nas.local/',
    'https://jobs.com:80@127.0.0.1/',
    'https://jobs.com\\@127.0.0.1/',
    'https://127.0.0.1./',
  ]) {
    abiertos.length = 0;
    const s = await seguir(malo);
    chequear(`no abre ${malo}`, !abiertos.length, `${abiertos} ${s.avisos}`);
  }
  abiertos.length = 0;
  await seguir('https://empleos.ejemplo.com.ar/postular?id=1');
  chequear('un sitio público se sigue abriendo', abiertos.length === 1, abiertos.join());

  const paginas = salteadas ? `, ${salteadas} páginas reales salteadas porque no están en esta carpeta` : '';
  console.log(`\n${fallas ? `${fallas} falla(s) de ${casos} casos` : `Todo OK: ${casos} casos`}${paginas}`);
  process.exit(fallas ? 1 : 0);
})();
