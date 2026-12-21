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
const modo = modoTexto.includes('regenerar') ? 'regenerar' : modoTexto.includes('ordenar') ? 'ordenar' : modoTexto.includes('traducir') ? 'traducir' : modoTexto.includes('convertir') ? 'convertir' : modoTexto.includes('detectar') ? 'detectar' : 'adaptar';
// Idioma del CV: 'auto' (el del aviso), 'es' o 'en'. "traducir" siempre va al inglés.
const idiomaTexto = String(form.idioma || 'auto').toLowerCase();
const idioma = modo === 'traducir' ? 'en' : ['es', 'en'].includes(idiomaTexto) ? idiomaTexto : 'auto';
// Con qué Claude se adapta el CV: 'claude_code' (tu suscripción, vía claude -p) o 'api' (API key en n8n)
const motor = String(form.motor || '').toLowerCase() === 'claude_code' ? 'claude_code' : 'api';
const url = String(form.url || '').trim();
const notas = String(form.notas || '').trim();
// Texto del aviso pegado a mano: sirve para cualquier oferta, también las que piden iniciar sesión. Manda sobre el archivo y la URL.
const sinOferta = ['convertir', 'traducir', 'ordenar', 'regenerar'].includes(modo);
const avisoTexto = sinOferta ? '' : String(form.aviso || '').replace(/\r\n?/g, '\n').trim();
if (avisoTexto && avisoTexto.replace(/\s/g, '').length < 80) throw new Error('El texto del aviso es muy corto. Pegá la descripción completa.');
const corto = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 120);
const puesto = corto(form.puesto);
const empresa = corto(form.empresa);
// Corregir un CV ya generado: se reescriben los archivos de su misma carpeta, siempre dentro de salidas\
const carpeta = String(form.carpeta || '');
const base = String(form.base || '');
if (modo === 'regenerar' && !(/^\d{4}-\d{2}-\d{2}_[A-Za-z0-9_-]+$/.test(carpeta) && /^[A-Za-z0-9_-]+$/.test(base))) throw new Error('Carpeta no válida.');

// Clasifica los archivos subidos por extensión: .htm/.html = oferta, .md/.markdown/.txt = CV
let html = '';
let md = '';
let mdNombre = '';
for (const [clave, info] of Object.entries(item.binary || {})) {
  const nombre = String(info.fileName || '').toLowerCase();
  const texto = (await this.helpers.getBinaryDataBuffer(0, clave)).toString('utf8');
  if (/\.(md|markdown|txt)$/.test(nombre)) { md = texto; mdNombre = info.fileName; }
  else if (/\.html?$/.test(nombre) && !avisoTexto) html = texto;
}

// Sin página subida, la baja scripts/descargar_pagina.js (nodo "Descargar oferta"): primero directo y,
// si la oferta se carga con JavaScript, con Edge o Chrome sin ventana. La URL va en base64 para que cmd no la toque.
if (modo === 'regenerar' && !md) throw new Error('No llegó el CV corregido.');
if (modo === 'ordenar' && !md) throw new Error('Para ordenar con Claude subí el CV importado (.txt o .md).');
let comandoDescarga = '';
if (!sinOferta && url && !/^https?:\/\/[^\s/]+/i.test(url)) throw new Error('La URL de la oferta tiene que empezar con http:// o https://.');
if (!sinOferta && !html && !avisoTexto) {
  if (!url) throw new Error('Pegá la URL de la oferta, el texto del aviso o subí la página guardada (.html).');
  const sep = config.sistema === 'windows' ? '\\' : '/';
  const script = [config.proyecto.replace(/[\\/]+$/, ''), 'scripts', 'descargar_pagina.js'].join(sep);
  const ruta = config.sistema === 'windows' ? script.replace(/\//g, '\\') : script;
  comandoDescarga = `node "${ruta}" ${Buffer.from(url, 'utf8').toString('base64')}`;
}

return [{ json: {
  ...config, modo, motor, idioma, url, notas, html, avisoTexto, puesto, empresa, carpeta, base, md, mdNombre, comandoDescarga,
  origen: avisoTexto ? 'texto pegado' : html ? 'archivo HTML' : (comandoDescarga ? 'URL' : ''),
} }];
