// Detecta qué ATS (o portal de empleo) hay detrás de una oferta, a partir de su URL y su HTML.
// Lo usan el nodo "Detectar ATS y extraer oferta" de n8n (se inyecta en /*ATS*/) y pruebas\probar_ats.js.
// Sin dependencias ni la clase URL: tiene que correr dentro del sandbox del nodo Code.

// Cada ATS: dominios propios (se comparan con el host completo o como subdominio), rutas (host + ruta),
// marcadores en el HTML (código que solo pone ese ATS) y parámetros de URL que lo delatan.
const ATS_LISTA = [
  { nombre: 'Avature', perfil: 'literal', dominios: ['avature.net', 'avacdn.net'], marcadores: ['avature.portal'], tips: 'tips.avature' },
  { nombre: 'Teamtailor', perfil: 'reclutador', dominios: ['teamtailor.com', 'teamtailor-cdn.com'], tips: 'tips.teamtailor' },
  { nombre: 'Eightfold AI', perfil: 'semantico', dominios: ['eightfold.ai'], tips: 'tips.eightfold_ai' },
  { nombre: 'Workday', perfil: 'literal', dominios: ['myworkdayjobs.com', 'myworkdaysite.com', 'myworkday.com'], tips: 'tips.workday' },
  {
    nombre: 'SAP SuccessFactors',
    perfil: 'literal',
    dominios: ['successfactors.com', 'successfactors.eu', 'sapsf.com', 'sapsf.eu'],
    tips: 'tips.sap_successfactors',
  },
  {
    nombre: 'Greenhouse',
    perfil: 'reclutador',
    dominios: ['greenhouse.io', 'grnh.se'],
    marcadores: ['grnhse_app', 'grnhse_iframe'],
    parametros: ['gh_jid', 'gh_src'],
    tips: 'tips.greenhouse',
  },
  { nombre: 'Lever', perfil: 'reclutador', dominios: ['lever.co'], parametros: ['lever-source', 'lever-origin'], tips: 'tips.lever' },
  { nombre: 'SmartRecruiters', perfil: 'reclutador', dominios: ['smartrecruiters.com'], tips: 'tips.smartrecruiters' },
  { nombre: 'iCIMS', perfil: 'literal', dominios: ['icims.com'], tips: 'tips.icims' },
  { nombre: 'Oracle Taleo', perfil: 'literal', dominios: ['taleo.net'], tips: 'tips.oracle_taleo' },
  {
    nombre: 'Oracle Recruiting Cloud',
    perfil: 'literal',
    rutas: ['oraclecloud.com/hcmui/candidateexperience'],
    tips: 'tips.oracle_recruiting_cloud',
  },
  { nombre: 'Workable', perfil: 'reclutador', dominios: ['workable.com'], tips: 'tips.workable' },
  { nombre: 'Recruitee', perfil: 'reclutador', dominios: ['recruitee.com'], tips: 'tips.recruitee' },
  { nombre: 'BambooHR', perfil: 'reclutador', dominios: ['bamboohr.com'], tips: 'tips.bamboohr' },
  { nombre: 'Ashby', perfil: 'reclutador', dominios: ['ashbyhq.com', 'ashbyprd.com'], tips: 'tips.ashby' },
  { nombre: 'Breezy HR', perfil: 'reclutador', dominios: ['breezy.hr'], tips: 'tips.parsea' },
  { nombre: 'JazzHR', perfil: 'reclutador', dominios: ['applytojob.com', 'jazzhr.com'], tips: 'tips.parsea' },
  { nombre: 'Personio', perfil: 'reclutador', dominios: ['personio.de', 'personio.com'], tips: 'tips.personio' },
  { nombre: 'Pinpoint', perfil: 'reclutador', dominios: ['pinpointhq.com'], tips: 'tips.parsea' },
  { nombre: 'Kenexa BrassRing (IBM)', perfil: 'literal', dominios: ['brassring.com'], tips: 'tips.kenexa_brassring_ibm' },
  { nombre: 'Jobvite', perfil: 'literal', dominios: ['jobvite.com'], tips: 'tips.parsea' },
  { nombre: 'Rippling', perfil: 'reclutador', rutas: ['ats.rippling.com'], tips: 'tips.parsea' },
  { nombre: 'Comeet', perfil: 'reclutador', dominios: ['comeet.com', 'comeet.co'], tips: 'tips.parsea' },
  { nombre: 'Zoho Recruit', perfil: 'reclutador', dominios: ['zohorecruit.com', 'zohorecruit.eu'], tips: 'tips.parsea' },
  {
    nombre: 'UKG (UltiPro)',
    perfil: 'literal',
    rutas: ['recruiting.ultipro.com', 'recruiting2.ultipro.com'],
    tips: 'tips.oracle_recruiting_cloud',
  },
  { nombre: 'Gupy', perfil: 'semantico', dominios: ['gupy.io'], tips: 'tips.gupy' },
  { nombre: 'HiringRoom', perfil: 'reclutador', dominios: ['hiringroom.com'], tips: 'tips.hiringroom' },
  { nombre: 'Factorial', perfil: 'reclutador', dominios: ['factorialhr.com', 'factorialhr.es'], tips: 'tips.factorial' },
  { nombre: 'Manatal', perfil: 'semantico', dominios: ['manatal.com', 'careers-page.com'], tips: 'tips.manatal' },
  { nombre: 'Orbio AI', perfil: 'semantico', dominios: ['orbioai.co'], tips: 'tips.orbio_ai' },
];

// Portales de empleo: solo cuentan si la oferta ESTÁ en el portal (URL de la página), no por un enlace de "compartir".
const PORTALES = [
  { nombre: 'LinkedIn', perfil: 'portal', dominios: ['linkedin.com'], tips: 'tips.linkedin' },
  { nombre: 'Computrabajo', perfil: 'portal', dominios: ['computrabajo.com'], tips: 'tips.computrabajo' },
  { nombre: 'Bumeran', perfil: 'portal', dominios: ['bumeran.com.ar', 'bumeran.com'], tips: 'tips.perfil_y_cv' },
  { nombre: 'ZonaJobs', perfil: 'portal', dominios: ['zonajobs.com.ar'], tips: 'tips.perfil_y_cv' },
  { nombre: 'Get on Board', perfil: 'portal', dominios: ['getonbrd.com', 'getonboard.com'], tips: 'tips.get_on_board' },
  { nombre: 'Indeed', perfil: 'portal', dominios: ['indeed.com'], tips: 'tips.indeed' },
  { nombre: 'Universia', perfil: 'portal', dominios: ['universia.net', 'universia.es'], tips: 'tips.universia' },
  { nombre: 'Glassdoor', perfil: 'portal', dominios: ['glassdoor.com', 'glassdoor.com.ar'], tips: 'tips.glassdoor' },
];

// Perfiles: cómo conviene escribir el CV según cómo trabaja cada tipo de sistema.
// Las reglas van al pedido a Claude (siempre por debajo de las reglas innegociables); "formato" es el archivo a subir.
const PERFILES = {
  literal: { formato: 'docx', reglas: 4 },
  semantico: { formato: 'pdf', reglas: 4 },
  reclutador: { formato: 'pdf', reglas: 3 },
  portal: { formato: 'pdf', reglas: 2 },
  estandar: { formato: 'pdf', reglas: 1 },
};
// Los textos están en idiomas/: perfil.<id>.nombre, .resumen, .archivo y .regla1, .regla2...
function perfilDe(id, T) {
  const p = PERFILES[id] ? id : 'estandar';
  return {
    id: p,
    nombre: T(`perfil.${p}.nombre`),
    resumen: T(`perfil.${p}.resumen`),
    formato: PERFILES[p].formato,
    aviso_formato: T(`perfil.${p}.archivo`),
    reglas: Array.from({ length: PERFILES[p].reglas }, (_, i) => T(`perfil.${p}.regla${i + 1}`)),
  };
}

// Peso de cada tipo de señal
const PESO = { url: 10, postulacion: 10, embebido: 6, recurso: 4, marcador: 4, referencia: 2, texto: 1 };
const decodificarHtml = s =>
  String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&#x2F;/gi, '/')
    .replace(/&#47;/g, '/')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

// Devuelve { host, ruta, query } de una URL absoluta o que empieza con //. Sin la clase URL a propósito.
function partirUrl(u) {
  const m = decodificarHtml(u)
    .trim()
    .match(/^(?:https?:)?\/\/([^/?#:\s]+)(?::\d+)?([^?#\s]*)(\?[^#\s]*)?/i);
  if (!m) return null;
  return { host: m[1].toLowerCase().replace(/^www\./, ''), ruta: (m[2] || '').toLowerCase(), query: (m[3] || '').toLowerCase() };
}

const hostCoincide = (host, dominio) => host === dominio || host.endsWith('.' + dominio);

// Dominios que aparecen en casi cualquier página y no son un ATS: CDNs, analítica, fuentes, redes, cookies
const IGNORAR = [
  'facebook.com',
  'facebook.net',
  'twitter.com',
  'x.com',
  'instagram.com',
  'tiktok.com',
  'youtube.com',
  'whatsapp.com',
  'google.com',
  'googleapis.com',
  'gstatic.com',
  'googletagmanager.com',
  'google-analytics.com',
  'doubleclick.net',
  'recaptcha.net',
  'apple.com',
  'onetrust.com',
  'cookielaw.org',
  'cookiebot.com',
  'cloudflare.com',
  'cloudflareinsights.com',
  'jsdelivr.net',
  'unpkg.com',
  'jquery.com',
  'bootstrapcdn.com',
  'fontawesome.com',
  'typekit.net',
  'hotjar.com',
  'clarity.ms',
  'bing.com',
  'licdn.com',
  'sentry.io',
  'sentry-cdn.com',
  'newrelic.com',
  'nr-data.net',
  'segment.com',
  'segment.io',
  'intercom.io',
  'gravatar.com',
  'polyfill.io',
  'cloudfront.net',
  'amazonaws.com',
  'azureedge.net',
  'akamaihd.net',
  'w3.org',
  'schema.org',
  'adoberesources.net',
  'adobedtm.com',
  'omtrdc.net',
  'demdex.net',
];
const ignorado = host => IGNORAR.some(d => hostCoincide(host, d));

// Dominio base para la lista: empresa.com, empresa.com.ar
function dominioBase(host) {
  const p = host.split('.');
  const n = p.length > 2 && /^(com|co|org|net|gob|gov|edu|ac)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2 ? 3 : 2;
  return p.slice(-n).join('.');
}

// Lista propia del usuario (ats_propios.json): [{ nombre, dominios: [...], tips }]
function normalizarPropios(propios) {
  return (Array.isArray(propios) ? propios : [])
    .filter(a => a && typeof a.nombre === 'string' && Array.isArray(a.dominios))
    .map(a => ({
      nombre: a.nombre.trim(),
      dominios: a.dominios.map(d => String(d).toLowerCase().trim()).filter(Boolean),
      propio: true,
      tips: String(a.tips || '').trim(),
      perfil: PERFILES[a.perfil] ? a.perfil : 'estandar',
    }))
    .filter(a => a.nombre && a.dominios.length);
}

function buscarEnLista(lista, partes) {
  if (!partes) return null;
  const hostRuta = partes.host + partes.ruta;
  for (const a of lista) {
    if ((a.dominios || []).some(d => hostCoincide(partes.host, d))) return a;
    if ((a.rutas || []).some(r => hostRuta.startsWith(r) || hostRuta.includes('.' + r))) return a;
  }
  return null;
}

// URL de la página: la que pegó el usuario, o la que el HTML guardado dice que tiene.
function urlsDeLaPagina(url, html, T) {
  const out = [];
  if (url) out.push({ url, origen: T('senal.url_pegada') });
  const canon =
    html.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i) ||
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i);
  if (canon) out.push({ url: canon[1], origen: T('senal.canonical') });
  const og = html.match(/<meta[^>]+property=["']og:url["'][^>]*content=["']([^"']+)["']/i);
  if (og) out.push({ url: og[1], origen: 'og:url' });
  const guardada = html.match(/<!--\s*saved from url=\(\d+\)(\S+?)\s*-->/i);
  if (guardada) out.push({ url: guardada[1], origen: T('senal.guardada') });
  return out.filter(x => partirUrl(x.url));
}

// Texto del botón o enlace, para saber si es "Postularme" / "Apply"
const PALABRAS_POSTULAR = /postul|aplic|apply|candidat|inscrib/i;

// T: textos en el idioma de la página (scripts/textos.js)
function detectarAts({ url = '', html = '', propios = [], T }) {
  html = String(html || '');
  const lista = [...ATS_LISTA, ...normalizarPropios(propios)];
  const low = html.toLowerCase();
  const evidencia = []; // { nombre, tipo, detalle }
  const agregar = (a, tipo, detalle) => {
    if (!evidencia.some(e => e.nombre === a.nombre && e.tipo === tipo && e.detalle === detalle))
      evidencia.push({ nombre: a.nombre, tipo, detalle });
  };

  // 1) URL de la página
  const paginas = urlsDeLaPagina(url, html, T);
  const hostsPagina = new Set();
  let portal = null;
  for (const p of paginas) {
    const partes = partirUrl(p.url);
    hostsPagina.add(partes.host);
    const a = buscarEnLista(lista, partes);
    if (a) agregar(a, 'url', `${p.origen}: ${partes.host}${partes.ruta.slice(0, 40)}`);
    for (const ats of lista)
      for (const q of ats.parametros || []) {
        if (new RegExp(`[?&]${q}=`).test(partes.query)) agregar(ats, 'url', `${p.origen}: ${T('senal.parametro', { nombre: q })}`);
      }
    portal = portal || buscarEnLista(PORTALES, partes);
  }

  // 2) URLs dentro de etiquetas, según para qué se usan
  const reEtiqueta = /<(a|form|script|iframe|link|img|source|meta)\b([^>]*)>/gi;
  for (const m of html.matchAll(reEtiqueta)) {
    const tag = m[1].toLowerCase();
    const attrs = m[2];
    for (const am of attrs.matchAll(/\b(href|src|action|data-src|content)\s*=\s*["']([^"']+)["']/gi)) {
      const partes = partirUrl(am[2]);
      if (!partes || hostsPagina.has(partes.host)) continue;
      const a = buscarEnLista(lista, partes);
      if (!a) continue;
      const donde = partes.host + partes.ruta.slice(0, 30);
      if (tag === 'script' || tag === 'iframe') agregar(a, 'embebido', `<${tag}> ${donde}`);
      else if (tag === 'form') agregar(a, 'postulacion', `<form> ${donde}`);
      else if (tag === 'a') {
        // Texto del enlace (hasta el </a>) para ver si es el botón de postulación
        const resto = html.slice(m.index, m.index + 600);
        const textoA = (resto.match(/>([\s\S]*?)<\/a>/i) || [])[1] || '';
        const esPostular = PALABRAS_POSTULAR.test(textoA.replace(/<[^>]+>/g, ' ')) || PALABRAS_POSTULAR.test(attrs);
        agregar(a, esPostular ? 'postulacion' : 'referencia', `<a> ${donde}`);
      } else agregar(a, 'recurso', `<${tag}> ${donde}`);
    }
  }

  // 3) URLs del ATS sueltas en el código (JSON, scripts inline)
  for (const m of html.matchAll(/(?:https?:)?\\?\/\\?\/([a-z0-9.-]+\.[a-z]{2,})/gi)) {
    const host = m[1].toLowerCase().replace(/^www\./, '');
    if (hostsPagina.has(host)) continue;
    const a = buscarEnLista(lista, { host, ruta: '', query: '' });
    if (a && !evidencia.some(e => e.nombre === a.nombre && e.tipo !== 'texto')) agregar(a, 'referencia', host);
  }

  // 4) Marcadores de código y menciones en el texto visible
  for (const a of lista) {
    for (const mk of a.marcadores || []) if (low.includes(mk.toLowerCase())) agregar(a, 'marcador', mk);
  }
  const visible = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  for (const a of lista) {
    const nombreCorto = a.nombre.split(/[ (]/)[0];
    if (nombreCorto.length > 3 && new RegExp(`\\b${nombreCorto}\\b`, 'i').test(visible))
      agregar(a, 'texto', T('senal.en_texto', { nombre: nombreCorto }));
  }

  // Puntaje por ATS: suma de la señal más fuerte de cada tipo
  const porAts = {};
  for (const e of evidencia) {
    const x = porAts[e.nombre] || (porAts[e.nombre] = { nombre: e.nombre, puntaje: 0, tipos: {}, evidencia: [] });
    if (!x.tipos[e.tipo]) {
      x.tipos[e.tipo] = [];
      x.puntaje += PESO[e.tipo];
    }
    x.tipos[e.tipo].push(e.detalle);
  }
  // Una línea de evidencia por tipo de señal, de la más fuerte a la más débil
  for (const x of Object.values(porAts)) {
    x.evidencia = Object.keys(x.tipos)
      .sort((a, b) => PESO[b] - PESO[a])
      .map(t => `${T(`senal.${t}`)}: ${x.tipos[t][0]}${x.tipos[t].length > 1 ? ` ${T('senal.mas', { n: x.tipos[t].length - 1 })}` : ''}`);
  }
  const ranking = Object.values(porAts).sort((a, b) => b.puntaje - a.puntaje);
  const mejor = ranking[0];
  const confianza = !mejor ? 'ninguna' : mejor.puntaje >= 10 ? 'alta' : mejor.puntaje >= 4 ? 'media' : 'baja';

  const avisos = [];
  if (portal && portal.nombre === 'LinkedIn') {
    if (/apply-link-offsite|offsite-apply/i.test(html)) avisos.push(T('detectar.linkedin_afuera'));
    else if (/apply-link-onsite|easy-apply|jobs-apply-button--top-card/i.test(html)) avisos.push(T('detectar.linkedin_adentro'));
    if (/authwall|login-form|sign-in-form/i.test(html) && !/jobs-guest|top-card-layout__title/i.test(html))
      avisos.push(T('detectar.linkedin_login'));
  }
  const soloMenciones = mejor && confianza === 'baja' ? T('detectar.solo_menciones', { nombre: mejor.nombre }) : '';
  if (soloMenciones) avisos.push(soloMenciones);

  let nombre,
    tips,
    tipo,
    claveTips = '';
  let propio = false,
    perfil = 'estandar';
  if (mejor && confianza !== 'baja') {
    nombre = mejor.nombre;
    tipo = 'ats';
    const a = lista.find(x => x.nombre === nombre);
    propio = !!a.propio;
    perfil = a.perfil || 'estandar';
    claveTips = a.propio ? (a.tips ? '' : 'tips.propio') : a.tips;
    tips = claveTips ? T(claveTips) : a.tips;
  } else if (portal) {
    nombre = portal.nombre;
    tipo = 'portal';
    claveTips = portal.tips;
    tips = T(claveTips);
    perfil = 'portal';
  } else {
    nombre = T('detectar.no_identificado');
    tipo = 'ninguno';
    claveTips = 'tips.ninguno';
    tips = T(claveTips);
  }

  return {
    nombre,
    tipo,
    confianza: tipo === 'ats' ? confianza : 'ninguna',
    puntaje: mejor ? mejor.puntaje : 0,
    evidencia: mejor && tipo === 'ats' ? mejor.evidencia : [],
    portal: portal ? portal.nombre : '',
    otros: ranking.filter(r => r !== mejor || tipo !== 'ats').map(r => ({ nombre: r.nombre, puntaje: r.puntaje })),
    tips,
    claveTips,
    avisos,
    soloMenciones,
    propio,
    perfil: perfilDe(perfil, T),
    enlacePostulacion: buscarEnlacePostulacion(html, hostsPagina),
    candidatos: tipo === 'ats' ? [] : buscarCandidatos(paginas, html, hostsPagina, T),
  };
}

// Dominios que podrían ser el ATS cuando no se reconoce ninguno, para que el usuario lo agregue a su lista
function buscarCandidatos(paginas, html, hostsPagina, T) {
  const out = [];
  const sumar = (host, donde) => {
    if (!host || ignorado(host) || buscarEnLista(PORTALES, { host, ruta: '', query: '' })) return;
    const dominio = dominioBase(host);
    if (!out.some(c => c.dominio === dominio)) out.push({ dominio, donde });
  };
  for (const p of paginas) sumar(partirUrl(p.url).host, T('oferta.url'));
  const enlace = partirUrl(buscarEnlacePostulacion(html, hostsPagina));
  if (enlace) sumar(enlace.host, T('senal.boton'));
  const DONDE = { form: T('senal.formulario'), iframe: 'iframe', script: 'script' };
  for (const m of String(html).matchAll(/<(form|iframe|script)\b([^>]*)>/gi)) {
    const u = (m[2].match(/\b(?:src|action|data-src)\s*=\s*["']([^"']+)["']/i) || [])[1];
    const partes = u && partirUrl(u);
    if (partes && !hostsPagina.has(partes.host)) sumar(partes.host, DONDE[m[1].toLowerCase()]);
  }
  return out.slice(0, 5);
}

// Enlaces "Postularme" que llevan a otro sitio (no portales ni redes): candidatos a seguir para ver el ATS real.
function buscarEnlacePostulacion(html, hostsPagina) {
  for (const m of String(html).matchAll(/<a\b([^>]*)>([\s\S]{0,400}?)<\/a>/gi)) {
    const href = (m[1].match(/\bhref\s*=\s*["']([^"']+)["']/i) || [])[1];
    const partes = href && partirUrl(href);
    if (!partes || (hostsPagina && hostsPagina.has(partes.host))) continue;
    if (ignorado(partes.host) || buscarEnLista(PORTALES, partes)) continue;
    const texto = m[2].replace(/<[^>]+>/g, ' ');
    if (PALABRAS_POSTULAR.test(texto) || /apply|postul/i.test(m[1].replace(/\bhref\s*=\s*["'][^"']*["']/i, '')))
      return decodificarHtml(href);
  }
  return '';
}

// El enlace "Postularme" lo escribe quien publicó la oferta: solo se abre si apunta a un sitio público con nombre.
// Afuera quedan las IP en cualquier formato, los nombres de la red local y las direcciones con usuario ("https://x.com@127.0.0.1").
function esSitioPublico(url) {
  const m = String(url || '')
    .trim()
    .match(/^https?:\/\/([^/?#\\@:\s]+)(?::\d+)?(?:[/?#]|$)/i);
  if (!m || !/^(?:[a-z0-9_-]+\.)+[a-z][a-z0-9-]*$/i.test(m[1])) return false;
  return !/\.(?:localhost|local|localdomain|internal|intranet|lan|home|corp|private|test|arpa)$/i.test(m[1]);
}

// Si la oferta está en un portal o el sitio de la empresa y hay un botón "Postularme" a otro sitio,
// lo sigue una vez (descargar: async url => html) y detecta el ATS ahí.
async function detectarSiguiendoEnlace({ url = '', html = '', propios = [], T }, descargar) {
  const r = detectarAts({ url, html, propios, T });
  if (r.confianza === 'alta' || !r.enlacePostulacion || !descargar) return r;
  const destino = r.enlacePostulacion;
  const directo = buscarEnLista([...ATS_LISTA, ...normalizarPropios(propios)], partirUrl(destino));
  if (!directo && !esSitioPublico(destino)) {
    r.avisos.push(T('detectar.no_publico'));
    return r;
  }
  let r2;
  try {
    r2 = directo
      ? detectarAts({ url: destino, html: '', propios, T })
      : detectarAts({ url: destino, html: await descargar(destino), propios, T });
  } catch (e) {
    r.avisos.push(T('detectar.error_enlace', { enlace: destino, motivo: String(e.message || e).slice(0, 120) }));
    return r;
  }
  if (r2.tipo !== 'ats' || r2.confianza === 'baja') return r;
  return {
    ...r2,
    portal: r.portal || r2.portal,
    evidencia: [`${T('senal.enlace')}: ${destino.slice(0, 80)}`, ...r2.evidencia],
    otros: r.otros.filter(o => o.nombre !== r2.nombre),
    avisos: [...r.avisos.filter(a => a !== r.soloMenciones), ...r2.avisos],
    enlacePostulacion: destino,
  };
}

// assemble.py busca esta línea entera para sacarla al pegar el archivo en los nodos
// prettier-ignore
if (typeof module !== 'undefined') { const T = require('./textos_node.js').textosDe('es'); module.exports = { detectarAts: (o = {}) => detectarAts({ T, ...o }), detectarSiguiendoEnlace: (o, d) => detectarSiguiendoEnlace({ T, ...o }, d), esSitioPublico, partirUrl, buscarEnLista, dominioBase, perfilDe: (id, t = T) => perfilDe(id, t), ATS_LISTA, PORTALES, PERFILES }; }
