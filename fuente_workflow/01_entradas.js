// ⚙️ CONFIGURACIÓN: cambiá estos valores si querés otro modelo.
// proyecto: assemble.py pone acá la ruta de la carpeta del proyecto al armar el workflow.
const config = {
  proyecto: '__CARPETA_PROYECTO__',
  modelo: 'claude-sonnet-5-5',
  sistema: 'windows', // 'windows' o 'linux'
};

/*TEXTOS*/
/*TOKEN*/
const item = $input.first();
const T = validarToken(item.json);
// Llega desde la página web (webhook POST multipart): los campos de texto vienen en body
const form = item.json.body || item.json;
const modoTexto = String(form.modo || 'adaptar').toLowerCase();
const modo = modoTexto.includes('regenerar')
  ? 'regenerar'
  : modoTexto.includes('ordenar')
    ? 'ordenar'
    : modoTexto.includes('traducir')
      ? 'traducir'
      : modoTexto.includes('convertir')
        ? 'convertir'
        : modoTexto.includes('detectar')
          ? 'detectar'
          : 'adaptar';
// Idioma del CV: 'auto' (el del aviso), 'es' o 'en'. "traducir" siempre va al inglés.
const idiomaTexto = String(form.idioma || 'auto').toLowerCase();
const idioma = modo === 'traducir' ? 'en' : ['es', 'en'].includes(idiomaTexto) ? idiomaTexto : 'auto';
// Con qué Claude se adapta el CV: 'claude_code' (tu suscripción, vía claude -p) o 'api' (API key en n8n)
const motor = String(form.motor || '').toLowerCase() === 'claude_code' ? 'claude_code' : 'api';
const url = String(form.url || '').trim();
const notas = String(form.notas || '').trim();
// Texto del aviso pegado a mano: sirve para cualquier oferta, también las que piden iniciar sesión. Manda sobre el archivo y la URL.
const sinOferta = ['convertir', 'traducir', 'ordenar', 'regenerar'].includes(modo);
const avisoTexto = sinOferta
  ? ''
  : String(form.aviso || '')
      .replace(/\r\n?/g, '\n')
      .trim();
if (avisoTexto && avisoTexto.replace(/\s/g, '').length < 80) throw new Error(T('error.aviso_corto'));
const corto = s =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
const puesto = corto(form.puesto);
const empresa = corto(form.empresa);
// Señales del ATS que lee la extensión del navegador: direcciones que aparecen en la página de la oferta, como [{ t: etiqueta, u: url, p: 1 si es "Postularme" }].
// Acompañan al texto del aviso, que solo no alcanza para saber qué ATS usa. Vienen de una página ajena: se acepta solo esa forma.
let senales = [];
if (avisoTexto && form.senales) {
  try {
    senales = JSON.parse(String(form.senales).slice(0, 60000));
  } catch (e) {
    /* cortadas o rotas: se sigue sin ellas */
  }
  senales = (Array.isArray(senales) ? senales : [])
    .filter(
      s =>
        s &&
        ['a', 'form', 'script', 'iframe', 'link', 'img', 'url'].includes(s.t) &&
        typeof s.u === 'string' &&
        s.u.length <= 500 &&
        /^https?:\/\/[^\s"'<>]+$/i.test(s.u),
    )
    .slice(0, 100)
    .map(s => ({ t: s.t, u: s.u, p: s.p ? 1 : 0 }));
}
const desdeExtension = !!avisoTexto && String(form.desde || '') === 'extension';
// Corregir un CV ya generado: se reescriben los archivos de su misma carpeta, siempre dentro de salidas\
const carpeta = String(form.carpeta || '');
const base = String(form.base || '');
if (modo === 'regenerar' && !(/^\d{4}-\d{2}-\d{2}_[A-Za-z0-9_-]+$/.test(carpeta) && /^[A-Za-z0-9_-]+$/.test(base)))
  throw new Error(T('error.carpeta'));

// Clasifica los archivos subidos por extensión: .htm/.html = oferta, .md/.markdown/.txt = CV
let html = '';
let md = '';
let mdNombre = '';
for (const [clave, info] of Object.entries(item.binary || {})) {
  const nombre = String(info.fileName || '').toLowerCase();
  const texto = (await this.helpers.getBinaryDataBuffer(0, clave)).toString('utf8');
  if (/\.(md|markdown|txt)$/.test(nombre)) {
    md = texto;
    mdNombre = info.fileName;
  } else if (/\.html?$/.test(nombre) && !avisoTexto) html = texto;
}

// Sin página subida, la baja scripts/descargar_pagina.js (nodo "Descargar oferta"): primero directo y,
// si la oferta se carga con JavaScript, con Edge o Chrome sin ventana. La URL va en base64 para que cmd no la toque.
if (modo === 'regenerar' && !md) throw new Error(T('error.sin_corregido'));
if (modo === 'ordenar' && !md) throw new Error(T('error.sin_importado'));
let comandoDescarga = '';
if (!sinOferta && url && !/^https?:\/\/[^\s/]+/i.test(url)) throw new Error(T('error.url_oferta'));
if (!sinOferta && !html && !avisoTexto) {
  if (!url) throw new Error(T('error.falta_oferta'));
  const sep = config.sistema === 'windows' ? '\\' : '/';
  const script = [config.proyecto.replace(/[\\/]+$/, ''), 'scripts', 'descargar_pagina.js'].join(sep);
  const ruta = config.sistema === 'windows' ? script.replace(/\//g, '\\') : script;
  comandoDescarga = `node "${ruta}" ${Buffer.from(url, 'utf8').toString('base64')} --idioma ${T.idioma}`;
}

return [
  {
    json: {
      ...config,
      lang: T.idioma,
      modo,
      motor,
      idioma,
      url,
      notas,
      html,
      avisoTexto,
      senales,
      puesto,
      empresa,
      carpeta,
      base,
      md,
      mdNombre,
      comandoDescarga,
      origen: desdeExtension
        ? T('origen.extension')
        : avisoTexto
          ? T('origen.texto')
          : html
            ? T('origen.archivo')
            : comandoDescarga
              ? 'URL'
              : '',
    },
  },
];
