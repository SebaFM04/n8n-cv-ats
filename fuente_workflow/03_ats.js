// Detecta el ATS por huellas en el HTML y extrae la descripción de la oferta.
// Si la oferta se bajó de la URL, el HTML viene de "Oferta descargada"; si se subió, de "Obtener entradas"
const d = $('Oferta descargada').isExecuted ? $('Oferta descargada').first().json : $('Obtener entradas').first().json;
// Con texto pegado no hay página, pero la extensión manda las direcciones que vio en ella: con eso se arma un HTML mínimo para el detector
const htmlDeSenales = lista => lista.map(({ t, u, p }) => {
  const url = u.replace(/&/g, '&amp;');
  return t === 'url' ? `<script>"${url}"</script>` : t === 'a' ? `<a href="${url}">${p ? 'Postularme' : 'enlace'}</a>` : t === 'form' ? `<form action="${url}"></form>`
    : t === 'link' ? `<link href="${url}">` : t === 'img' ? `<img src="${url}">` : `<${t} src="${url}"></${t}>`;
}).join('\n');
const senales = d.avisoTexto ? d.senales || [] : [];
const html = d.html || htmlDeSenales(senales);

/*ATS*/
/*COBERTURA*/
/*IDIOMA*/

// Detecta el ATS por URL y HTML; si hay un botón "Postularme" a otro sitio, lo sigue una vez.
const descargar = async u => {
  const r = await this.helpers.httpRequest({
    method: 'GET', url: u, json: false, timeout: 15000,
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'es-AR,es;q=0.9,en;q=0.8' },
  });
  return typeof r === 'string' ? r : JSON.stringify(r);
};
// Lista propia del usuario (ats_propios.json, nodo "Leer ATS propios"). Si no existe o está rota, se sigue sin ella.
let propios = [];
const avisosLista = [];
try {
  const it = $input.first();
  if (it.binary && it.binary.data) propios = JSON.parse((await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8'));
} catch (e) {
  avisosLista.push(`Tu lista de ATS (ats_propios.json) tiene un error y no la pude usar: ${String(e.message).slice(0, 120)}`);
}
const ats = await detectarSiguiendoEnlace({ url: d.url, html, propios }, descargar);

// Texto plano desde HTML
const decode = s => s
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const toText = h => decode(String(h || '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<(br|\/p|\/li|\/h\d|\/div|li)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '))
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

// JobPosting en JSON-LD (lo traen casi todos los ATS)
let posting = null;
for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
  try {
    let data = JSON.parse(m[1].trim());
    const lista = Array.isArray(data) ? data : (data['@graph'] || [data]);
    const jp = lista.find(x => x && String(x['@type']).includes('JobPosting'));
    if (jp) { posting = jp; break; }
  } catch (e) { /* JSON-LD inválido: se ignora */ }
}

const meta = name => {
  const r = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i');
  const m = html.match(r);
  return m ? decode(m[1]) : '';
};
const tituloHtml = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';

// Texto pegado: el puesto y la empresa son los que se escribieron o, si no, la primera línea corta del aviso
const pegado = d.avisoTexto || '';
const primeraLinea = (pegado.split('\n').map(l => l.trim()).find(Boolean) || '').slice(0, 100);
// Primero el título del JSON-LD: el de la página suele traer agregados ("Oferta de empleo: ..., Empresa")
const tituloPagina = (meta('og:title') || toText(tituloHtml) || '').trim();
const titulo = pegado ? d.puesto || primeraLinea : String((posting && posting.title && toText(posting.title)) || tituloPagina).trim();
const empresa = pegado ? d.empresa || '' : (posting && posting.hiringOrganization && posting.hiringOrganization.name) || meta('og:site_name') || '';
const descripcionPosting = posting && posting.description ? toText(posting.description) : '';
let descripcion = pegado || descripcionPosting;
const cuerpo = toText((html.match(/<body[\s\S]*<\/body>/i) || [html])[0]);
if (!pegado && descripcion.length < 600) descripcion = (descripcion + '\n\n--- Texto de la página ---\n' + cuerpo).trim();
descripcion = descripcion.slice(0, 15000);

const ubic = posting && posting.jobLocation
  ? [].concat(posting.jobLocation).map(l => l.address && [l.address.addressLocality, l.address.addressCountry].filter(Boolean).join(', ')).filter(Boolean).join(' / ')
  : '';

const avisos = [...(d.avisosDescarga || []), ...avisosLista, ...ats.avisos];
if (posting && posting.title && tituloPagina && !tituloPagina.toLowerCase().includes(String(posting.title).toLowerCase().slice(0, 12)))
  avisos.push(`El título de la página ("${tituloPagina}") no coincide con el JSON-LD ("${posting.title}"). Puede que la descripción completa no esté en el HTML.`);
if (pegado && ats.tipo !== 'ats') avisos.push(senales.length ? 'No pude saber qué ATS usa esta oferta: el CV sale con el formato estándar.' : d.url ? 'Usé el texto que pegaste. Por la URL sola no pude saber qué ATS usa: el CV sale con el formato estándar.' : 'Usé el texto que pegaste. Si además ponés la URL de la oferta, puedo detectar qué ATS usa.');
if (!posting && !pegado) avisos.push('La página no trae JobPosting estructurado; usé el texto visible.');
if (pegado.length > 15000) avisos.push('El aviso es muy largo: usé los primeros 15.000 caracteres.');
const palabrasPosting = descripcionPosting.split(/\s+/).filter(Boolean).length;
if (descripcionPosting.length >= 300 && descripcionPosting.length < 800)
  avisos.push(`El aviso es corto (${palabrasPosting} palabras): pide pocas cosas, así que hay pocas palabras clave para cubrir. No es un error de la descarga.`);
else if (!pegado && descripcion.replace(/--- Texto de la página ---/, '').trim().length < 800)
  avisos.push('La oferta tiene muy poco texto: puede que la descripción se cargue después de abrir la página. Abrila en el navegador, copiá el texto del aviso y pegalo acá.');

// Carpeta de salida (fecha y hora de Argentina para no pisar corridas anteriores)
const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
const ahora = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
const sello = ahora.slice(0, 10) + '_' + ahora.slice(11, 19).replace(/:/g, '');
// El título del JSON-LD es solo el puesto; el de la página a veces empieza con la empresa
const puestoCorto = (posting && posting.title) || titulo.split(/\s[-|–]\s/).find(p => !empresa || !p.includes(empresa)) || titulo;
const carpeta = `${d.proyecto}/salidas/${sello}_${slug(empresa) || 'Empresa'}_${slug(puestoCorto) || 'Puesto'}`;
const base = `CV_${slug(empresa) || 'Empresa'}`;
// Palabras clave del aviso que tiene tu CV fuente (diccionario de scripts/cobertura.js, sin IA)
const fuente = $('Preparar CV fuente').first().json;
const cob = cobertura({ aviso: `${titulo}\n${posting && posting.description ? toText(posting.description) : descripcion}`, fuente: fuente.fuenteTexto });
// Idioma: el pedido o, en "auto", el del aviso; si no se puede saber, el del CV fuente
const pedido = $('Obtener entradas').first().json.idioma || 'auto';
const idiomaAviso = detectarIdioma(`${titulo}\n${descripcion}`).idioma;
const idiomaFuente = detectarIdioma(fuente.fuenteTexto).idioma || 'es';
const idioma = { aviso: idiomaAviso, fuente: idiomaFuente, elegido: pedido,
  cv: idiomaValido(pedido !== 'auto' ? pedido : idiomaAviso || idiomaFuente) };
const atsInfo = { nombre: ats.nombre, perfil: ats.perfil, tipo: ats.tipo, confianza: ats.confianza, evidencia: ats.evidencia, portal: ats.portal,
  enlace: ats.enlacePostulacion, tips: ats.tips, otros: ats.otros.map(x => x.nombre), propio: !!ats.propio, candidatos: ats.candidatos || [] };
const respuesta = { ok: true, modo: 'detectar', ats: atsInfo, oferta: { titulo, empresa, ubicacion: ubic }, avisos, cobertura: cob, idioma };
return [{ json: {
  respuesta, atsInfo, perfil: ats.perfil, cobertura: cob, idioma,
  carpeta, base,
  proyecto: d.proyecto, modelo: d.modelo, sistema: d.sistema, notas: d.notas, url: d.url, origen: d.origen,
  ats: ats.nombre, ats_tipo: ats.tipo, ats_confianza: ats.confianza, ats_evidencia: ats.evidencia, ats_tips: ats.tips,
  portal: ats.portal, enlace_postulacion: ats.enlacePostulacion,
  otros_ats: ats.otros.map(x => x.nombre),
  oferta: { titulo, empresa, ubicacion: ubic, tipo: posting ? posting.employmentType || '' : '', descripcion },
  avisos,
} }];
