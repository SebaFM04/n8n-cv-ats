// Detecta el ATS por huellas en el HTML y extrae la descripción de la oferta.
// Si la oferta se bajó de la URL, el HTML viene de "Oferta descargada"; si se subió, de "Obtener entradas"
const d = $('Oferta descargada').isExecuted ? $('Oferta descargada').first().json : $('Obtener entradas').first().json;
// Con texto pegado no hay página, pero la extensión manda las direcciones que vio en ella: con eso se arma un HTML mínimo para el detector
const htmlDeSenales = lista =>
  lista
    .map(({ t, u, p }) => {
      const url = u.replace(/&/g, '&amp;');
      return t === 'url'
        ? `<script>"${url}"</script>`
        : t === 'a'
          ? `<a href="${url}">${p ? 'Postularme' : 'enlace'}</a>`
          : t === 'form'
            ? `<form action="${url}"></form>`
            : t === 'link'
              ? `<link href="${url}">`
              : t === 'img'
                ? `<img src="${url}">`
                : `<${t} src="${url}"></${t}>`;
    })
    .join('\n');
const senales = d.avisoTexto ? d.senales || [] : [];
const html = d.html || htmlDeSenales(senales);

/*TEXTOS*/
const T = textosDe($('Obtener entradas').first().json.lang);
/*COMUNES*/
/*ATS*/
/*TEXTO_OFERTA*/
/*COBERTURA*/
/*IDIOMA*/

// Detecta el ATS por URL y HTML; si hay un botón "Postularme" a otro sitio, lo sigue una vez.
const descargar = async u => {
  const r = await this.helpers.httpRequest({
    method: 'GET',
    url: u,
    json: false,
    timeout: 15000,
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
  avisosLista.push(T('aviso.lista_rota', { motivo: String(e.message).slice(0, 120) }));
}
const ats = await detectarSiguiendoEnlace({ url: d.url, html, propios, T }, descargar);

// Texto que se ve en la página. Lo escondido no se le pasa a Claude: se junta aparte para buscarle órdenes
const escondido = [];
const visible = ({ texto, oculto }) => {
  if (oculto) escondido.push(oculto);
  return texto;
};
const limpio = s => visible(sinInvisibles(s));
const toText = h => limpio(visible(leerHtml(h)));

// JobPosting en JSON-LD (lo traen casi todos los ATS)
let posting = null;
for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
  try {
    let data = JSON.parse(m[1].trim());
    const lista = Array.isArray(data) ? data : data['@graph'] || [data];
    const jp = lista.find(x => x && String(x['@type']).includes('JobPosting'));
    if (jp) {
      posting = jp;
      break;
    }
  } catch {
    /* JSON-LD inválido: se ignora */
  }
}

// Etiquetas <meta>, con sus atributos en cualquier orden. El valor termina en la misma comilla con la que empieza: "L'Oréal"
const metas = [...html.matchAll(/<meta\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)].map(m =>
  Object.fromEntries(
    [...m[1].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)].map(a => [a[1].toLowerCase(), a[2] ?? a[3] ?? a[4]]),
  ),
);
const meta = name => {
  const m = metas.find(x => [x.property, x.name].some(n => String(n).toLowerCase() === name) && x.content);
  return m ? toText(m.content) : '';
};
const tituloHtml = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';

// Texto pegado: el puesto y la empresa son los que se escribieron o, si no, la primera línea corta del aviso
const pegado = limpio(d.avisoTexto);
const primeraLinea = (
  pegado
    .split('\n')
    .map(l => l.trim())
    .find(Boolean) || ''
).slice(0, 100);
// Primero el título del JSON-LD: el de la página suele traer agregados ("Oferta de empleo: ..., Empresa")
const tituloPagina = (meta('og:title') || toText(tituloHtml) || '').trim();
const tituloPosting = posting && posting.title ? toText(posting.title) : '';
const titulo = pegado ? limpio(d.puesto) || primeraLinea : tituloPosting || tituloPagina;
// En un portal, el nombre del sitio es el del portal, no el de la empresa: ahí queda vacía y la busca Claude en el aviso
const sitio = meta('og:site_name');
const esPortal = [...PORTALES, ...ATS_LISTA].some(x => x.nombre.toLowerCase() === sitio.toLowerCase());
const empresa = pegado
  ? limpio(d.empresa)
  : limpio(posting && posting.hiringOrganization && posting.hiringOrganization.name) || (esPortal ? '' : sitio);
const descripcionPosting = posting && posting.description ? toText(posting.description) : '';
let descripcion = pegado || descripcionPosting;
const separador = `--- ${T('oferta.texto_pagina')} ---`;
const cuerpo = toText((html.match(/<body[\s\S]*<\/body>/i) || [html])[0]);
if (!pegado && descripcion.length < 600) descripcion = (descripcion + `\n\n${separador}\n` + cuerpo).trim();
const cortada = descripcion.length > 15000;
descripcion = descripcion.slice(0, 15000);

// En los datos estructurados, el país y la dirección pueden venir como texto o como { name: ... }, y la lista puede traer vacíos
const nombreDe = x => (typeof x === 'string' ? x : (x && x.name) || '');
const ubic = []
  .concat((posting && posting.jobLocation) || [])
  .map(l => l && l.address)
  .map(a => (typeof a === 'string' ? a : a ? [nombreDe(a.addressLocality), nombreDe(a.addressCountry)].filter(Boolean).join(', ') : ''))
  .filter(Boolean)
  .map(limpio)
  .join(' / ');

// Frases que le hablan a una IA (o piden escribir algo puntual), a la vista o escondidas: se muestran y, si son órdenes, no van en el pedido
const ordenes = [
  ...[titulo, empresa, ubic, descripcion].flatMap(x => buscarOrdenes(x)).map(x => ({ ...x, oculto: false })),
  ...escondido.flatMap(x => buscarOrdenes(x)).map(x => ({ ...x, oculto: true })),
].filter((x, i, l) => l.findIndex(y => y.texto === x.texto) === i);

const avisos = [...(d.avisosDescarga || []), ...avisosLista, ...ats.avisos];
if (tituloPosting && tituloPagina && !tituloPagina.toLowerCase().includes(tituloPosting.toLowerCase().slice(0, 12)))
  avisos.push(T('aviso.titulo_distinto', { pagina: tituloPagina, datos: tituloPosting }));
if (pegado && ats.tipo !== 'ats') avisos.push(senales.length ? T('aviso.sin_ats') : d.url ? T('aviso.texto_url') : T('aviso.texto'));
if (!posting && !pegado) avisos.push(T('aviso.sin_jobposting'));
if (cortada) avisos.push(T('aviso.largo'));
const palabrasPosting = descripcionPosting.split(/\s+/).filter(Boolean).length;
if (descripcionPosting.length >= 300 && descripcionPosting.length < 800) avisos.push(T('aviso.corto', { n: palabrasPosting }));
else if (!pegado && descripcion.replace(separador, '').trim().length < 800) avisos.push(T('aviso.poco_texto'));

// Carpeta de salida (con fecha y hora, para no pisar corridas anteriores)
const slug = s =>
  sinAcentos(s)
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
const sello = selloLocal(new Date());
// El título del JSON-LD es solo el puesto; el de la página a veces empieza con la empresa
const puestoCorto = tituloPosting || titulo.split(/\s[-|–]\s/).find(p => !empresa || !p.includes(empresa)) || titulo;
const carpeta = `${d.proyecto}/salidas/${sello}_${slug(empresa) || 'Empresa'}_${slug(puestoCorto) || 'Puesto'}`;
const base = `CV_${slug(empresa) || 'Empresa'}`;
// Palabras clave del aviso que tiene tu CV fuente (diccionario de scripts/cobertura.js, sin IA)
const fuente = $('Preparar CV fuente').first().json;
const cob = cobertura({ aviso: `${titulo}\n${descripcionPosting || descripcion}`, fuente: fuente.fuenteTexto });
// Idioma: el pedido o, en "auto", el del aviso; si no se puede saber, el del CV fuente
const pedido = $('Obtener entradas').first().json.idioma || 'auto';
const idiomaAviso = detectarIdioma(`${titulo}\n${descripcion}`).idioma;
const idiomaFuente = detectarIdioma(fuente.fuenteTexto).idioma || 'es';
const idioma = {
  aviso: idiomaAviso,
  fuente: idiomaFuente,
  elegido: pedido,
  cv: idiomaValido(pedido !== 'auto' ? pedido : idiomaAviso || idiomaFuente),
};
const atsInfo = {
  nombre: ats.nombre,
  perfil: ats.perfil,
  tipo: ats.tipo,
  confianza: ats.confianza,
  evidencia: ats.evidencia,
  portal: ats.portal,
  enlace: ats.enlacePostulacion,
  tips: ats.tips,
  otros: ats.otros.map(x => x.nombre),
  propio: !!ats.propio,
  candidatos: ats.candidatos || [],
};
const respuesta = {
  ok: true,
  modo: 'detectar',
  ats: atsInfo,
  oferta: { titulo, empresa, ubicacion: ubic },
  avisos,
  cobertura: cob,
  idioma,
  ordenes,
};
// Las instrucciones a Claude van siempre en español, aunque la página esté en otro idioma
const enEspanol = textosDe('es');
const paraClaude = {
  ats: ats.tipo === 'ninguno' ? enEspanol('detectar.no_identificado') : ats.nombre,
  tips: ats.claveTips ? enEspanol(ats.claveTips) : ats.tips,
  perfil: perfilDe(ats.perfil.id, enEspanol),
};
return [
  {
    json: {
      respuesta,
      atsInfo,
      paraClaude,
      perfil: ats.perfil,
      cobertura: cob,
      idioma,
      carpeta,
      base,
      proyecto: d.proyecto,
      modelo: d.modelo,
      notas: d.notas,
      url: d.url,
      origen: d.origen,
      ats: ats.nombre,
      ats_tipo: ats.tipo,
      ats_confianza: ats.confianza,
      ats_evidencia: ats.evidencia,
      ats_tips: ats.tips,
      portal: ats.portal,
      enlace_postulacion: ats.enlacePostulacion,
      otros_ats: ats.otros.map(x => x.nombre),
      oferta: { titulo, empresa, ubicacion: ubic, tipo: limpio(posting && posting.employmentType), descripcion },
      avisos,
      ordenes,
    },
  },
];
