// Detecta qué ATS (o portal de empleo) hay detrás de una oferta, a partir de su URL y su HTML.
// Lo usan el nodo "Detectar ATS y extraer oferta" de n8n (se inyecta en /*ATS*/) y pruebas\probar_ats.js.
// Sin dependencias ni la clase URL: tiene que correr dentro del sandbox del nodo Code.

// Cada ATS: dominios propios (se comparan con el host completo o como subdominio), rutas (host + ruta),
// marcadores en el HTML (código que solo pone ese ATS) y parámetros de URL que lo delatan.
const ATS_LISTA = [
  { nombre: 'Avature', dominios: ['avature.net', 'avacdn.net'], marcadores: ['avature.portal'],
    tips: 'El CV se parsea para crear tu perfil. Revisá a mano experiencia y educación autocompletadas. A veces la descripción se carga aparte: si sale incompleta, guardá la página con el detalle visible.' },
  { nombre: 'Teamtailor', dominios: ['teamtailor.com', 'teamtailor-cdn.com'],
    tips: 'El CV queda en tu perfil de candidato y el reclutador busca por palabras. Usá las mismas palabras que el aviso. Si hay campo de carta, completalo.' },
  { nombre: 'Eightfold AI', dominios: ['eightfold.ai'],
    tips: 'Arma un perfil de habilidades a partir del CV y lo compara con el puesto. Nombrá tecnologías y habilidades con las mismas palabras del aviso, en el perfil y en la sección de habilidades.' },
  { nombre: 'Workday', dominios: ['myworkdayjobs.com', 'myworkdaysite.com', 'myworkday.com'],
    tips: 'Autocompleta experiencia y educación desde el CV: revisá cada campo antes de enviar. Preferí DOCX o PDF de texto simple.' },
  { nombre: 'SAP SuccessFactors', dominios: ['successfactors.com', 'successfactors.eu', 'sapsf.com', 'sapsf.eu'],
    tips: 'Es sensible a fuentes sin Unicode y a formatos raros. Usá el PDF de texto o el DOCX y revisá los campos autocompletados.' },
  { nombre: 'Greenhouse', dominios: ['greenhouse.io', 'grnh.se'], marcadores: ['grnhse_app', 'grnhse_iframe'], parametros: ['gh_jid', 'gh_src'],
    tips: 'Los reclutadores filtran por palabras clave y preguntas del formulario. Respondé las preguntas de forma coherente con el CV.' },
  { nombre: 'Lever', dominios: ['lever.co'], parametros: ['lever-source', 'lever-origin'],
    tips: 'Parsea el CV para completar el perfil. Las palabras del aviso en el CV ayudan en las búsquedas del reclutador.' },
  { nombre: 'SmartRecruiters', dominios: ['smartrecruiters.com'],
    tips: 'Autocompleta desde el CV. Revisá fechas y puestos.' },
  { nombre: 'iCIMS', dominios: ['icims.com'],
    tips: 'Parsea el CV para el perfil. Mantené secciones con títulos estándar.' },
  { nombre: 'Oracle Taleo', dominios: ['taleo.net'],
    tips: 'Parser antiguo: formato muy simple, una columna, sin tablas. El DOCX suele andar mejor.' },
  { nombre: 'Oracle Recruiting Cloud', rutas: ['oraclecloud.com/hcmui/candidateexperience'],
    tips: 'Autocompleta desde el CV. Revisá cada campo.' },
  { nombre: 'Workable', dominios: ['workable.com'],
    tips: 'Parsea el CV y lo muestra con resumen. Palabras clave del aviso en perfil y habilidades.' },
  { nombre: 'Recruitee', dominios: ['recruitee.com'], tips: 'Parsea el CV para el perfil del candidato.' },
  { nombre: 'BambooHR', dominios: ['bamboohr.com'], tips: 'Formulario simple. El reclutador lee el CV directamente.' },
  { nombre: 'Ashby', dominios: ['ashbyhq.com', 'ashbyprd.com'], tips: 'Parsea el CV y permite búsqueda por palabras clave.' },
  { nombre: 'Breezy HR', dominios: ['breezy.hr'], tips: 'Parsea el CV para el perfil.' },
  { nombre: 'JazzHR', dominios: ['applytojob.com', 'jazzhr.com'], tips: 'Parsea el CV para el perfil.' },
  { nombre: 'Personio', dominios: ['personio.de', 'personio.com'], tips: 'Formulario con adjunto. El reclutador revisa el documento.' },
  { nombre: 'Pinpoint', dominios: ['pinpointhq.com'], tips: 'Parsea el CV para el perfil.' },
  { nombre: 'Kenexa BrassRing (IBM)', dominios: ['brassring.com'], tips: 'Parser antiguo: formato muy simple.' },
  { nombre: 'Jobvite', dominios: ['jobvite.com'], tips: 'Parsea el CV para el perfil.' },
  { nombre: 'Rippling', rutas: ['ats.rippling.com'], tips: 'Parsea el CV para el perfil.' },
  { nombre: 'Comeet', dominios: ['comeet.com', 'comeet.co'], tips: 'Parsea el CV para el perfil.' },
  { nombre: 'Zoho Recruit', dominios: ['zohorecruit.com', 'zohorecruit.eu'], tips: 'Parsea el CV para el perfil.' },
  { nombre: 'UKG (UltiPro)', rutas: ['recruiting.ultipro.com', 'recruiting2.ultipro.com'], tips: 'Autocompleta desde el CV. Revisá cada campo.' },
  { nombre: 'Gupy', dominios: ['gupy.io'], tips: 'Muy usado en LATAM. Completá todos los campos del perfil además del CV.' },
  { nombre: 'HiringRoom', dominios: ['hiringroom.com'], tips: 'Muy usado en Argentina. Completá los campos del formulario coherentes con el CV.' },
  { nombre: 'Factorial', dominios: ['factorialhr.com', 'factorialhr.es'], tips: 'Formulario con adjunto.' },
  { nombre: 'Manatal', dominios: ['manatal.com', 'careers-page.com'], tips: 'Parsea el CV y hace matching por palabras clave.' },
];

// Portales de empleo: solo cuentan si la oferta ESTÁ en el portal (URL de la página), no por un enlace de "compartir".
const PORTALES = [
  { nombre: 'LinkedIn', dominios: ['linkedin.com'],
    tips: 'Si es Solicitud sencilla (Easy Apply), también pesa tu perfil de LinkedIn: alinealo con el CV.' },
  { nombre: 'Computrabajo', dominios: ['computrabajo.com'], tips: 'Usa el perfil de la plataforma: actualizalo con las mismas palabras del CV.' },
  { nombre: 'Bumeran', dominios: ['bumeran.com.ar', 'bumeran.com'], tips: 'Usa el perfil de la plataforma además del CV adjunto.' },
  { nombre: 'ZonaJobs', dominios: ['zonajobs.com.ar'], tips: 'Usa el perfil de la plataforma además del CV adjunto.' },
  { nombre: 'Get on Board', dominios: ['getonbrd.com', 'getonboard.com'], tips: 'Usa tu perfil de la plataforma además del CV.' },
  { nombre: 'Indeed', dominios: ['indeed.com'], tips: 'Si la postulación es dentro de Indeed, pesa tu perfil de Indeed además del CV.' },
  { nombre: 'Glassdoor', dominios: ['glassdoor.com', 'glassdoor.com.ar'], tips: 'Suele redirigir al sitio de la empresa: pegá esa URL para detectar el ATS real.' },
];

// Peso de cada tipo de señal
const PESO = { url: 10, postulacion: 10, embebido: 6, recurso: 4, marcador: 4, referencia: 2, texto: 1 };
const DESCRIPCION = {
  url: 'URL de la oferta', postulacion: 'enlace o formulario de postulación', embebido: 'script o iframe del ATS',
  recurso: 'recurso cargado desde el ATS', marcador: 'código propio del ATS', referencia: 'URL del ATS dentro del código',
  texto: 'mención en el texto',
};

const decodificarHtml = s => String(s || '')
  .replace(/&amp;/g, '&').replace(/&#x2F;/gi, '/').replace(/&#47;/g, '/').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// Devuelve { host, ruta, query } de una URL absoluta o que empieza con //. Sin la clase URL a propósito.
function partirUrl(u) {
  const m = decodificarHtml(u).trim().match(/^(?:https?:)?\/\/([^/?#:\s]+)(?::\d+)?([^?#\s]*)(\?[^#\s]*)?/i);
  if (!m) return null;
  return { host: m[1].toLowerCase().replace(/^www\./, ''), ruta: (m[2] || '').toLowerCase(), query: (m[3] || '').toLowerCase() };
}

const hostCoincide = (host, dominio) => host === dominio || host.endsWith('.' + dominio);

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
function urlsDeLaPagina(url, html) {
  const out = [];
  if (url) out.push({ url, origen: 'URL pegada en el formulario' });
  const canon = html.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i) || html.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i);
  if (canon) out.push({ url: canon[1], origen: 'link canonical' });
  const og = html.match(/<meta[^>]+property=["']og:url["'][^>]*content=["']([^"']+)["']/i);
  if (og) out.push({ url: og[1], origen: 'og:url' });
  const guardada = html.match(/<!--\s*saved from url=\(\d+\)(\S+?)\s*-->/i);
  if (guardada) out.push({ url: guardada[1], origen: 'página guardada desde' });
  return out.filter(x => partirUrl(x.url));
}

// Texto del botón o enlace, para saber si es "Postularme" / "Apply"
const PALABRAS_POSTULAR = /postul|aplic|apply|candidat|inscrib/i;

function detectarAts({ url = '', html = '' } = {}) {
  html = String(html || '');
  const low = html.toLowerCase();
  const evidencia = []; // { nombre, tipo, detalle }
  const agregar = (a, tipo, detalle) => {
    if (!evidencia.some(e => e.nombre === a.nombre && e.tipo === tipo && e.detalle === detalle)) evidencia.push({ nombre: a.nombre, tipo, detalle });
  };

  // 1) URL de la página
  const paginas = urlsDeLaPagina(url, html);
  const hostsPagina = new Set();
  let portal = null;
  for (const p of paginas) {
    const partes = partirUrl(p.url);
    hostsPagina.add(partes.host);
    const a = buscarEnLista(ATS_LISTA, partes);
    if (a) agregar(a, 'url', `${p.origen}: ${partes.host}${partes.ruta.slice(0, 40)}`);
    for (const ats of ATS_LISTA) for (const q of ats.parametros || []) {
      if (new RegExp(`[?&]${q}=`).test(partes.query)) agregar(ats, 'url', `${p.origen}: parámetro ${q}`);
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
      const a = buscarEnLista(ATS_LISTA, partes);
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
    const a = buscarEnLista(ATS_LISTA, { host, ruta: '', query: '' });
    if (a && !evidencia.some(e => e.nombre === a.nombre && e.tipo !== 'texto')) agregar(a, 'referencia', host);
  }

  // 4) Marcadores de código y menciones en el texto visible
  for (const a of ATS_LISTA) {
    for (const mk of a.marcadores || []) if (low.includes(mk.toLowerCase())) agregar(a, 'marcador', mk);
  }
  const visible = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
  for (const a of ATS_LISTA) {
    const nombreCorto = a.nombre.split(/[ (]/)[0];
    if (nombreCorto.length > 3 && new RegExp(`\\b${nombreCorto}\\b`, 'i').test(visible)) agregar(a, 'texto', `"${nombreCorto}" en el texto`);
  }

  // Puntaje por ATS: suma de la señal más fuerte de cada tipo
  const porAts = {};
  for (const e of evidencia) {
    const x = porAts[e.nombre] || (porAts[e.nombre] = { nombre: e.nombre, puntaje: 0, tipos: {}, evidencia: [] });
    if (!x.tipos[e.tipo]) { x.tipos[e.tipo] = []; x.puntaje += PESO[e.tipo]; }
    x.tipos[e.tipo].push(e.detalle);
  }
  // Una línea de evidencia por tipo de señal, de la más fuerte a la más débil
  for (const x of Object.values(porAts)) {
    x.evidencia = Object.keys(x.tipos).sort((a, b) => PESO[b] - PESO[a])
      .map(t => `${DESCRIPCION[t]}: ${x.tipos[t][0]}${x.tipos[t].length > 1 ? ` (y ${x.tipos[t].length - 1} más)` : ''}`);
  }
  const ranking = Object.values(porAts).sort((a, b) => b.puntaje - a.puntaje);
  const mejor = ranking[0];
  const confianza = !mejor ? 'ninguna' : mejor.puntaje >= 10 ? 'alta' : mejor.puntaje >= 4 ? 'media' : 'baja';

  const avisos = [];
  if (portal && portal.nombre === 'LinkedIn') {
    if (/apply-link-offsite|offsite-apply/i.test(html))
      avisos.push('La postulación es fuera de LinkedIn y LinkedIn no muestra ese enlace sin iniciar sesión. Para detectar el ATS real, pegá la URL a la que te lleva el botón "Postularme".');
    else if (/apply-link-onsite|easy-apply|jobs-apply-button--top-card/i.test(html))
      avisos.push('Parece Solicitud sencilla (Easy Apply): la postulación queda dentro de LinkedIn.');
    if (/authwall|login-form|sign-in-form/i.test(html) && !/jobs-guest|top-card-layout__title/i.test(html))
      avisos.push('LinkedIn devolvió una página de inicio de sesión: guardá la oferta como HTML desde el navegador y subila.');
  }
  if (mejor && confianza === 'baja')
    avisos.push(`Solo encontré menciones de ${mejor.nombre} en el texto: puede no ser el ATS de esta oferta.`);

  let nombre, tips, tipo;
  if (mejor && confianza !== 'baja') { nombre = mejor.nombre; tipo = 'ats'; tips = ATS_LISTA.find(a => a.nombre === nombre).tips; }
  else if (portal) { nombre = portal.nombre; tipo = 'portal'; tips = portal.tips; }
  else { nombre = 'No identificado'; tipo = 'ninguno'; tips = 'No reconocí el ATS. Uso formato estándar compatible con la mayoría.'; }

  return {
    nombre, tipo, confianza: tipo === 'ats' ? confianza : 'ninguna',
    puntaje: mejor ? mejor.puntaje : 0,
    evidencia: mejor && tipo === 'ats' ? mejor.evidencia : [],
    portal: portal ? portal.nombre : '',
    otros: ranking.filter(r => r !== mejor || tipo !== 'ats').map(r => ({ nombre: r.nombre, puntaje: r.puntaje })),
    tips, avisos,
    enlacePostulacion: buscarEnlacePostulacion(html, hostsPagina),
  };
}

// Enlaces "Postularme" que llevan a otro sitio (no portales ni redes): candidatos a seguir para ver el ATS real.
function buscarEnlacePostulacion(html, hostsPagina) {
  const ignorar = ['facebook.com', 'twitter.com', 'x.com', 'instagram.com', 'tiktok.com', 'youtube.com', 'whatsapp.com',
    'google.com', 'apple.com', 'onetrust.com', 'cookielaw.org'];
  for (const m of String(html).matchAll(/<a\b([^>]*)>([\s\S]{0,400}?)<\/a>/gi)) {
    const href = (m[1].match(/\bhref\s*=\s*["']([^"']+)["']/i) || [])[1];
    const partes = href && partirUrl(href);
    if (!partes || (hostsPagina && hostsPagina.has(partes.host))) continue;
    if (ignorar.some(d => hostCoincide(partes.host, d)) || buscarEnLista(PORTALES, partes)) continue;
    const texto = m[2].replace(/<[^>]+>/g, ' ');
    if (PALABRAS_POSTULAR.test(texto) || /apply|postul/i.test(m[1].replace(/\bhref\s*=\s*["'][^"']*["']/i, ''))) return decodificarHtml(href);
  }
  return '';
}

// Si la oferta está en un portal o el sitio de la empresa y hay un botón "Postularme" a otro sitio,
// lo sigue una vez (descargar: async url => html) y detecta el ATS ahí.
async function detectarSiguiendoEnlace({ url = '', html = '' }, descargar) {
  const r = detectarAts({ url, html });
  if (r.confianza === 'alta' || !r.enlacePostulacion || !descargar) return r;
  const destino = r.enlacePostulacion;
  const directo = buscarEnLista(ATS_LISTA, partirUrl(destino));
  let r2;
  try {
    r2 = directo ? detectarAts({ url: destino, html: '' }) : detectarAts({ url: destino, html: await descargar(destino) });
  } catch (e) {
    r.avisos.push(`No pude abrir el enlace de postulación (${destino}): ${String(e.message || e).slice(0, 120)}`);
    return r;
  }
  if (r2.tipo !== 'ats' || r2.confianza === 'baja') return r;
  return {
    ...r2,
    portal: r.portal || r2.portal,
    evidencia: [`enlace de postulación de la oferta: ${destino.slice(0, 80)}`, ...r2.evidencia],
    otros: r.otros.filter(o => o.nombre !== r2.nombre),
    avisos: [...r.avisos.filter(a => !/Solo encontré menciones/.test(a)), ...r2.avisos],
    enlacePostulacion: destino,
  };
}

if (typeof module !== 'undefined') module.exports = { detectarAts, detectarSiguiendoEnlace, partirUrl, ATS_LISTA, PORTALES };
