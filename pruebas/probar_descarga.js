// Prueba scripts\descargar_pagina.js sin internet: levanta un servidor local con páginas de ejemplo.
// Uso: node pruebas\probar_descarga.js
// Si no hay Edge ni Chrome (o CV_NAVEGADOR), la prueba con JavaScript se saltea.
const http = require('http');
const path = require('path');
const { execFile } = require('child_process');

const script = path.join(__dirname, '..', 'scripts', 'descargar_pagina.js');
const relleno = 'Responsabilidades del puesto y requisitos de la búsqueda. '.repeat(40);

const PAGINAS = {
  '/estatica': `<html><head><title>Oferta estática</title></head><body><h1>Desarrollador .NET</h1><p>${relleno}</p></body></html>`,
  '/con-js': `<html><head><title>Oferta con JS</title></head><body><div id="app"></div>
    <script>setTimeout(() => { document.getElementById('app').innerHTML = '<h1>Analista de Sistemas</h1><p>' + ${JSON.stringify(relleno)} + '</p><p>MARCA_JS_OK</p>'; }, 300);</script></body></html>`,
  '/bloqueada': '<html><head><title>Un momento…</title></head><body><h1>Security Check</h1><p>Enable JavaScript and cookies to continue</p></body></html>',
};

const correr = url => new Promise(resolve => {
  execFile(process.execPath, [script, Buffer.from(url).toString('base64')], { timeout: 90000, maxBuffer: 50 * 1024 * 1024 },
    (err, stdout) => { try { resolve(JSON.parse(stdout)); } catch { resolve({ ok: false, message: `salida inválida: ${err ? err.message : stdout.slice(0, 200)}` }); } });
});

(async () => {
  const servidor = http.createServer((req, res) => {
    const html = PAGINAS[req.url];
    res.writeHead(html ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html || 'no existe');
  });
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const hayNavegador = !!(process.env.CV_NAVEGADOR || require('fs').existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
    || ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].some(n =>
      (process.env.PATH || '').split(path.delimiter).some(d => require('fs').existsSync(path.join(d, n)))));

  let fallas = 0;
  const chequear = (nombre, ok, detalle) => { console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${detalle}`}`); if (!ok) fallas++; };

  let r = await correr(`${base}/estatica`);
  chequear('página estática se baja directo', r.ok && r.metodo === 'directa' && r.html.includes('Desarrollador .NET'), JSON.stringify(r).slice(0, 200));

  r = await correr(`${base}/bloqueada`);
  chequear('control anti-bots avisa en vez de seguir', !r.ok && r.bloqueo && /Ctrl\+S/.test(r.message), JSON.stringify(r).slice(0, 200));

  r = await correr('file:///c:/windows/win.ini');
  chequear('rechaza URLs que no son http/https', !r.ok && /http/.test(r.message), JSON.stringify(r).slice(0, 200));

  r = await correr('javascript:alert(1)');
  chequear('rechaza javascript:', !r.ok, JSON.stringify(r).slice(0, 200));

  if (hayNavegador) {
    r = await correr(`${base}/con-js`);
    chequear('página con JavaScript se abre con el navegador', r.ok && r.metodo === 'navegador' && r.html.includes('MARCA_JS_OK'), JSON.stringify({ ...r, html: (r.html || '').slice(0, 150) }));
  } else {
    console.log('--    sin Edge ni Chrome: salteo la prueba con JavaScript');
  }

  servidor.close();
  console.log(fallas ? `${fallas} prueba(s) fallaron.` : 'Todo OK.');
  process.exit(fallas ? 1 : 0);
})();
