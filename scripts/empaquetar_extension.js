// Arma la extensión para Firefox: mismo código que extension/, con el manifest que pide Firefox, en un .zip listo para firmar en
// addons.mozilla.org. Chromium no lo necesita: carga la carpeta extension/ directo.
// Uso: node scripts/empaquetar_extension.js [salida.zip]
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { locales } = require('./idiomas.js');

const ID_FIREFOX = 'cv-postulaciones@sebafm04.github.io';
// Dónde busca Firefox las versiones nuevas (lo publica .github/publicar_extension.js). NO CAMBIAR: cada Firefox sigue usando la dirección
// de la versión que tiene instalada, así que con otra dejaría de enterarse de las nuevas
const SITIO = 'https://sebafm04.github.io/n8n-cv-ats/extension/';
const CARPETA = path.join(__dirname, '..', 'extension');

function manifestFirefox(m) {
  const { key, minimum_chrome_version, side_panel, background, permissions, ...resto } = m;
  return {
    ...resto,
    permissions: permissions.filter(p => p !== 'sidePanel'),
    background: { scripts: [background.service_worker] },
    sidebar_action: {
      default_panel: side_panel.default_path,
      default_title: m.name,
      default_icon: m.action.default_icon,
      open_at_install: false,
    },
    // websiteContent: el texto de la oferta sale del navegador hacia el programa de esta PC, que se lo pasa a Claude
    browser_specific_settings: {
      gecko: {
        id: ID_FIREFOX,
        update_url: `${SITIO}updates.json`,
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['websiteContent'] },
      },
    },
  };
}

// Zip sin compresión ni librerías. La fecha es fija: el mismo código da siempre el mismo archivo
function zip(archivos) {
  const partes = [];
  const indice = [];
  let pos = 0;
  for (const [nombre, datos] of archivos) {
    const n = Buffer.from(nombre, 'utf8');
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(0x800, 6);
    h.writeUInt16LE(0x5821, 12);
    h.writeUInt32LE(zlib.crc32(datos), 14);
    h.writeUInt32LE(datos.length, 18);
    h.writeUInt32LE(datos.length, 22);
    h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    h.copy(c, 6, 4, 30);
    c.writeUInt32LE(pos, 42);
    partes.push(h, n, datos);
    indice.push(c, n);
    pos += 30 + n.length + datos.length;
  }
  const ind = Buffer.concat(indice);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(archivos.length, 8);
  fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(ind.length, 12);
  fin.writeUInt32LE(pos, 16);
  return Buffer.concat([...partes, ind, fin]);
}

function empaquetar(carpeta = CARPETA, cambiar = m => m) {
  const manifest = cambiar(manifestFirefox(JSON.parse(fs.readFileSync(path.join(carpeta, 'manifest.json'), 'utf8'))));
  const nombres = fs
    .readdirSync(carpeta, { recursive: true, withFileTypes: true })
    .filter(d => d.isFile())
    .map(d => path.relative(carpeta, path.join(d.parentPath, d.name)).replace(/\\/g, '/'))
    .filter(n => !n.startsWith('_locales/'));
  // Los textos salen siempre de idiomas/, así entran los idiomas nuevos aunque nadie haya corrido "idiomas.js generar"
  const textos = Object.entries(locales()).map(([c, t]) => [`_locales/${c}/messages.json`, Buffer.from(t, 'utf8')]);
  const archivos = [
    ...nombres.map(n => [
      n,
      n === 'manifest.json' ? Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8') : fs.readFileSync(path.join(carpeta, n)),
    ]),
    ...textos,
  ].sort(([a], [b]) => (a < b ? -1 : 1));
  return { manifest, archivos, zip: zip(archivos) };
}

// Lo que lee Firefox en update_url. versiones: [{ version, archivo, sha256 }]
function updatesJson(versiones, sitio = SITIO) {
  return {
    addons: {
      [ID_FIREFOX]: {
        updates: versiones.map(v => ({
          version: v.version,
          update_link: `${sitio}${v.archivo}`,
          update_hash: `sha256:${v.sha256}`,
          applications: { gecko: { strict_min_version: '140.0' } },
        })),
      },
    },
  };
}

module.exports = { empaquetar, updatesJson, zip, ID_FIREFOX, SITIO };
if (require.main === module) {
  const r = empaquetar();
  const salida = path.resolve(process.argv[2] || `extension_firefox_${r.manifest.version}.zip`);
  fs.writeFileSync(salida, r.zip);
  console.log(`Lista para firmar: ${salida} (${r.archivos.length} archivos)`);
}
