// Servidor para probar la extensión sin n8n: sirve la página real y contesta con respuestas armadas por los nodos reales del flujo.
// También sirve las ofertas inventadas y una web ajena que intenta usar la página del programa.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { correrNodo, RAIZ } = require('../correr_nodo.js');
const { ESTADOS_POSTULACION } = require('../../scripts/comunes.js');
const { aplicar, LEGITIMOS } = require('../trampas.js');
const { armarPagina } = require('../../scripts/idiomas.js');

const TOKEN = 'clave-de-prueba';
const REQ =
  'Buscamos una persona para desarrollar en C# y .NET. Vas a trabajar con SQL Server, APIs REST y Git, junto a un equipo de cinco personas. '.repeat(
    6,
  );
const oferta = (puesto, empresa) =>
  `<!doctype html><title>${puesto}</title><script type="application/ld+json">${JSON.stringify({ '@type': 'JobPosting', title: puesto, description: `<p>${REQ}</p>`, hiringOrganization: { name: empresa } })}</script><h1>${puesto}</h1><p>${REQ}</p><a href="https://jobs.lever.co/acme/1">Postularme</a>`;

async function respuestaAdaptar(puesto, empresa) {
  const md = fs.readFileSync(path.join(RAIZ, 'cv_ejemplo.md'), 'utf8').replace('JUANA EJEMPLO PÉREZ', 'ANA PRUEBA');
  const f = (
    await correrNodo('Preparar CV fuente', {
      binarios: { data: { fileName: 'cv_maestro.md', texto: md } },
      nodos: { 'Obtener entradas': { modo: 'adaptar', md: '', mdNombre: '' } },
    })
  ).json;
  const o = {
    proyecto: 'C:/x',
    carpeta: 'C:/x/salidas/2026-01-01_000000_X',
    base: 'CV_X',
    origen: 'prueba',
    url: '',
    avisos: [],
    idioma: { cv: 'es', elegido: 'auto', aviso: 'es' },
    oferta: { titulo: puesto, empresa, ubicacion: '' },
    cobertura: { terminos: [] },
    ats: 'Lever',
    ats_tipo: 'ats',
    ats_confianza: 'alta',
    ats_evidencia: [],
    otros_ats: [],
    ats_tips: '',
    perfil: { nombre: 'x', resumen: '', reglas: [], aviso_formato: '' },
    atsInfo: { nombre: 'Lever', tipo: 'ats', confianza: 'alta', evidencia: [] },
  };
  const cv = aplicar(
    LEGITIMOS.find(c => c.id === 'igual'),
    f.cvBase,
  );
  return (
    await correrNodo('Validar respuesta de Claude', {
      json: { content: [{ type: 'text', text: JSON.stringify({ cv, informe: {} }) }] },
      nodos: {
        'Obtener entradas': { modo: 'adaptar', motor: 'api' },
        'Preparar CV fuente': f,
        'Detectar ATS y extraer oferta': o,
        'Armar pedido a Claude': {},
      },
    })
  ).json.respuesta;
}

// idioma: el que se eligió en la página. demora: cuánto tarda "Claude". pedidos: los modos que llegaron, en orden
// flowViejo: como queda la página si n8n tiene cargado un flow anterior. 'textos': de antes de las traducciones, no le pone los textos.
// 'pedazos': de antes de partir la página, no le pone los archivos de web/
async function levantar({ puerto = 0, demora = 1500, idioma = 'es', flowViejo = '' } = {}) {
  const web = flowViejo
    ? fs
        .readFileSync(path.join(RAIZ, 'web', 'index.html'), 'utf8')
        .replace('__TEMA__', 'auto')
        .replace(/__(TEXTOS|COMUNES)_JS__/g, (marcador, cual) =>
          flowViejo === 'textos' ? marcador : fs.readFileSync(path.join(RAIZ, 'scripts', `${cual.toLowerCase()}.js`), 'utf8'),
        )
    : armarPagina({ idioma, token: TOKEN });
  const pedidos = [];
  const servidor = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x');
    const html = (t, extra = {}) => {
      r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...extra });
      r.end(t);
    };
    if (u.pathname === '/oferta') return html(oferta('Desarrollador .NET Jr', 'Acme SA'));
    if (u.pathname === '/otra') return html(oferta('Analista Java', 'Otra SA'));
    if (u.pathname === '/lista')
      return html(
        `<!doctype html><title>Empleos</title><h1>Empleos</h1><ul>${Array.from({ length: 20 }, (_, i) => `<li><a href="/o/${i}">Oferta número ${i} de una empresa importante</a></li>`).join('')}</ul>`,
      );
    if (u.pathname === '/ajena')
      return html(`<!doctype html><title>Web ajena</title><iframe id="f" src="${u.searchParams.get('p')}/webhook/cv#mi-cv" width="600" height="600"></iframe><script>
      window.respuestas = []; addEventListener('message', e => respuestas.push(e.data));
      setInterval(() => { for (const m of [{ tipo: 'cv-hola', version: '1.0.0' }, { tipo: 'cv-oferta', oferta: { texto: 'x'.repeat(200), url: 'https://ataque.com' } }]) f.contentWindow.postMessage(m, '*'); }, 200);</script>`);
    // Igual que n8n: la página corre aislada, sin origen propio
    if (u.pathname === '/webhook/cv')
      return html(web, {
        'Content-Security-Policy':
          'sandbox allow-downloads allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-scripts',
      });
    if (!u.pathname.startsWith('/webhook/cv/')) {
      r.writeHead(404);
      return r.end();
    }
    r.setHeader('Access-Control-Allow-Origin', q.headers.origin || '*');
    const json = x => {
      r.writeHead(200, { 'Content-Type': 'application/json' });
      r.end(JSON.stringify(x));
    };
    if (u.searchParams.get('t') !== TOKEN) {
      r.statusCode = 500;
      return r.end('{"ok":false,"message":"sin clave"}');
    }
    if (u.pathname.endsWith('/archivo')) {
      r.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${u.searchParams.get('nombre')}"`,
      });
      return r.end('%PDF-1.4 prueba');
    }
    if (u.pathname.endsWith('/procesar')) {
      const cuerpo = Buffer.concat(await q.toArray()).toString('utf8');
      const campo = n => (cuerpo.match(new RegExp(`name="${n}"\r\n\r\n([\\s\\S]*?)\r\n--`)) || [])[1] || '';
      const p = Object.fromEntries(['modo', 'url', 'aviso', 'puesto', 'empresa', 'desde', 'senales', 'motor'].map(n => [n, campo(n)]));
      pedidos.push(p);
      if (p.modo === 'detectar')
        return json({
          ok: true,
          modo: 'detectar',
          ats: { nombre: 'Lever', tipo: 'ats', confianza: 'alta', evidencia: [] },
          oferta: {},
          avisos: [],
          cobertura: { total: 5, tenes: 4 },
          idioma: null,
        });
      const res = await respuestaAdaptar(p.puesto, p.empresa);
      return setTimeout(() => json(res), demora);
    }
    json({ ok: true, postulaciones: [], avisos: [], estados: ESTADOS_POSTULACION, md: '', propios: [], conocidos: [] });
  });
  await new Promise(ok => servidor.listen(puerto, '127.0.0.1', ok));
  return {
    url: `http://localhost:${servidor.address().port}`,
    puerto: servidor.address().port,
    pedidos,
    cerrar: () =>
      new Promise(ok => {
        servidor.closeAllConnections();
        servidor.close(ok);
      }),
  };
}
module.exports = { levantar };
