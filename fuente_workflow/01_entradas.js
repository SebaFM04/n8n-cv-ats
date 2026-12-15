// ⚙️ CONFIGURACIÓN: cambiá estos valores si querés otro modelo.
// proyecto: assemble.py pone acá la ruta de la carpeta del proyecto al armar el workflow.
const config = {
  proyecto: '__CARPETA_PROYECTO__',
  modelo: 'claude-sonnet-5-5',
  sistema: 'windows', // 'windows' o 'linux'
};

const item = $input.first();
// Llega desde la página web (webhook POST multipart): los campos de texto vienen en body
const form = item.json.body || item.json;
const modoTexto = String(form.modo || 'adaptar').toLowerCase();
const modo = modoTexto.includes('convertir') ? 'convertir' : modoTexto.includes('detectar') ? 'detectar' : 'adaptar';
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

if (modo !== 'convertir' && !html) {
  if (!url) throw new Error('Pegá la URL de la oferta o subí la página guardada (.html).');
  html = await this.helpers.httpRequest({
    method: 'GET',
    url,
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'es-AR,es;q=0.9,en;q=0.8' },
    json: false,
  });
  html = typeof html === 'string' ? html : JSON.stringify(html);
}

return [{ json: {
  ...config, modo, motor, url, notas, html, md, mdNombre,
  origen: html ? (url && !Object.keys(item.binary || {}).some(k => /\.html?$/i.test(item.binary[k].fileName || '')) ? 'URL' : 'archivo HTML') : '',
} }];
