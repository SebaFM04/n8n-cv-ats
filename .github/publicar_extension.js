// Agrega al sitio de GitHub Pages la extensión firmada para Firefox y el updates.json que Firefox consulta una vez por día.
// Los .xpi salen de las releases firefox-vX.Y.Z. Si no las puede consultar, falla: así queda publicado lo anterior.
// Uso: GH_TOKEN=... node .github/publicar_extension.js _site
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { createHash } = require('crypto');
const { updatesJson } = require('../scripts/empaquetar_extension.js');

function publicar(sitio, gh = args => execFileSync('gh', args, { encoding: 'utf8' })) {
  const carpeta = path.join(sitio, 'extension');
  fs.mkdirSync(carpeta, { recursive: true });
  const n = v => v.split('.').map(Number);
  // Las dos últimas: la anterior queda por si alguien la está bajando justo ahora
  const versiones = JSON.parse(gh(['release', 'list', '--limit', '1000', '--exclude-drafts', '--json', 'tagName']))
    .map(r => (/^firefox-v(\d+\.\d+\.\d+)$/.exec(r.tagName) || [])[1])
    .filter(Boolean)
    .sort((a, b) => n(b)[0] - n(a)[0] || n(b)[1] - n(a)[1] || n(b)[2] - n(a)[2])
    .slice(0, 2)
    .map(version => {
      const archivo = `cv-postulaciones-${version}.xpi`;
      gh(['release', 'download', `firefox-v${version}`, '--pattern', archivo, '--dir', carpeta]);
      const xpi = fs.readFileSync(path.join(carpeta, archivo));
      return { version, archivo, sha256: createHash('sha256').update(xpi).digest('hex') };
    });
  if (versiones.length) fs.copyFileSync(path.join(carpeta, versiones[0].archivo), path.join(carpeta, 'cv-postulaciones.xpi')); // enlace fijo para instalarla
  fs.writeFileSync(path.join(carpeta, 'updates.json'), JSON.stringify(updatesJson(versiones), null, 2) + os.EOL);
  return versiones;
}

module.exports = { publicar };
if (require.main === module)
  console.log(
    `Extensión para Firefox: ${
      publicar(process.argv[2])
        .map(v => v.version)
        .join(', ') || 'todavía no hay ninguna firmada'
    }`,
  );
