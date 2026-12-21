// ⚙️ CONFIGURACIÓN: cambiá estos valores si querés otro modelo.
// proyecto: assemble.py pone acá la ruta de la carpeta del proyecto al armar el workflow.
const config = {
  proyecto: '__CARPETA_PROYECTO__',
  modelo: 'claude-sonnet-5-5',
  sistema: 'windows', // 'windows' o 'linux'
};

/*TOKEN*/
const item = $input.first();
validarToken(item.json);
// Llega desde la página web (webhook POST multipart): los campos de texto vienen en body
const form = item.json.body || item.json;
const modoTexto = String(form.modo || 'adaptar').toLowerCase();
const modo = modoTexto.includes('ordenar') ? 'ordenar' : modoTexto.includes('traducir') ? 'traducir' : modoTexto.includes('convertir') ? 'convertir' : modoTexto.includes('detectar') ? 'detectar' : 'adaptar';
// Idioma del CV: 'auto' (el del aviso), 'es' o 'en'. "traducir" siempre va al inglés.
const idiomaTexto = String(form.idioma || 'auto').toLowerCase();
const idioma = modo === 'traducir' ? 'en' : ['es', 'en'].includes(idiomaTexto) ? idiomaTexto : 'auto';
// Con qué Claude se adapta el CV: 'claude_code' (tu suscripción, vía claude -p) o 'api' (API key en n8n)
const motor = String(form.motor || '').toLowerCase() === 'claude_code' ? 'claude_code' : 'api';
const url = String(form.url || '').trim();
const notas = String(form.notas || '').trim();

// Clasifica los archivos subidos por extensión: .htm/.html = oferta, .md/.markdown/.txt = CV
let html = '';
let md = '';
let mdNombre = '';
for (const [clave, info] of Object.entries(item.binary || {})) {
  const nombre = String(info.fileName || '').toLowerCase();
  const texto = (await this.helpers.getBinaryDataBuffer(0, clave)).toString('utf8');
  if (/\.(md|markdown|txt)$/.test(nombre)) { md = texto; mdNombre = info.fileName; }
  else if (/\.html?$/.test(nombre)) html = texto;
}

// Sin página subida, la baja scripts/descargar_pagina.js (nodo "Descargar oferta"): primero directo y,
// si la oferta se carga con JavaScript, con Edge o Chrome sin ventana. La URL va en base64 para que cmd no la toque.
if (modo === 'ordenar' && !md) throw new Error('Para ordenar con Claude subí el CV importado (.txt o .md).');
let comandoDescarga = '';
if (!['convertir', 'traducir', 'ordenar'].includes(modo) && !html) {
  if (!url) throw new Error('Pegá la URL de la oferta o subí la página guardada (.html).');
  if (!/^https?:\/\/[^\s/]+/i.test(url)) throw new Error('La URL de la oferta tiene que empezar con http:// o https://.');
  const sep = config.sistema === 'windows' ? '\\' : '/';
  const script = [config.proyecto.replace(/[\\/]+$/, ''), 'scripts', 'descargar_pagina.js'].join(sep);
  const ruta = config.sistema === 'windows' ? script.replace(/\//g, '\\') : script;
  comandoDescarga = `node "${ruta}" ${Buffer.from(url, 'utf8').toString('base64')}`;
}

return [{ json: {
  ...config, modo, motor, idioma, url, notas, html, md, mdNombre, comandoDescarga,
  origen: html ? 'archivo HTML' : (comandoDescarga ? 'URL' : ''),
} }];
