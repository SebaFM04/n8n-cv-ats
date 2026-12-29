// Baja las páginas de ofertas de pruebas\ats\urls.tsv (no se suben a git porque son de terceros).
// Uso: node pruebas\descargar_ats.js   Las ofertas vencen: si alguna da 404, reemplazala por otra del mismo ATS.
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'ats');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
(async () => {
  for (const linea of fs.readFileSync(path.join(dir, 'urls.tsv'), 'utf8').trim().split(/\r?\n/)) {
    const [nombre, url] = linea.split('\t');
    if (!/^https?:/.test(url)) {
      console.log(`${nombre}: sin URL, se usa la copia local si existe`);
      continue;
    }
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'es-AR,es;q=0.9,en;q=0.8' } });
      fs.writeFileSync(path.join(dir, nombre + '.html'), await r.text());
      console.log(`${nombre}: ${r.status}`);
    } catch (e) {
      console.log(`${nombre}: error ${e.message}`);
    }
  }
})();
