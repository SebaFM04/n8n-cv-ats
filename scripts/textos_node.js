// Lee las traducciones del disco, para los scripts que corren con Node: textosDe('en') devuelve T. Ver scripts/textos.js.
const fs = require('fs');
const path = require('path');
const Textos = require('./textos.js');

const CARPETA = path.join(__dirname, '..', 'idiomas');
const CODIGO = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;

// Un archivo roto no frena nada: ese idioma no aparece (scripts/idiomas.js revisar dice qué tiene mal)
function catalogos(carpeta = CARPETA) {
  const out = {};
  for (const archivo of fs.readdirSync(carpeta).sort()) {
    const codigo = archivo.replace(/\.json$/, '');
    if (codigo === archivo || !CODIGO.test(codigo)) continue;
    try {
      out[codigo] = JSON.parse(fs.readFileSync(path.join(carpeta, archivo), 'utf8').replace(/^\ufeff/, ''));
    } catch {
      /* se saltea */
    }
  }
  return out;
}
const textosDe = idioma => Textos.crear(catalogos(), CODIGO.test(idioma || '') ? idioma : 'es');

// --idioma en: así le pasa el flujo el idioma de la página a cada script
function idiomaPedido(args = process.argv) {
  const i = args.indexOf('--idioma');
  return i < 0 ? 'es' : args[i + 1];
}

// Para las ventanas: el idioma elegido en la página o, si no eligió, el de Windows. CV_IDIOMA lo fuerza
function deVentana() {
  let idioma = process.env.CV_IDIOMA;
  if (!idioma)
    try {
      idioma = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'preferencias.json'), 'utf8')).idioma;
    } catch {
      /* no eligió ninguno */
    }
  if (!idioma || idioma === 'auto') idioma = Intl.DateTimeFormat().resolvedOptions().locale;
  return textosDe(Textos.elegir([idioma], Object.keys(catalogos())));
}

module.exports = { idiomaPedido, deVentana, catalogos, textosDe, CARPETA, CODIGO };
if (require.main === module) console.log(deVentana()(process.argv[2] || '')); // node scripts/textos_node.js ventana.arrancando
