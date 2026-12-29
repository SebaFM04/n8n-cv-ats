// Falla si la extensión cambió desde la última versión del programa y nadie subió su número: sin eso, a los navegadores no les llega.
// Uso: node .github/version_extension.js   (necesita las etiquetas de git)
const { execFileSync } = require('child_process');
const { empaquetar } = require('../scripts/empaquetar_extension.js');

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const ultima = git('tag', '--list', 'v*', '--sort=-v:refname')
  .split('\n')
  .find(t => /^v\d+\.\d+\.\d+$/.test(t));
const actual = empaquetar().manifest.version;
let anterior = '';
if (ultima) {
  try {
    anterior = JSON.parse(
      execFileSync('git', ['show', `${ultima}:extension/manifest.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }),
    ).version;
  } catch {
    /* esa versión todavía no traía la extensión */
  }
}
if (!anterior) {
  console.log('No hay una versión anterior de la extensión para comparar');
  process.exit(0);
}
const cambio = git('diff', '--name-only', ultima, '--', 'extension', ':!extension/_locales'); // las traducciones no obligan a subir la versión
const n = v => v.split('.').reduce((t, x) => t * 10000 + Number(x), 0);
if (n(actual) < n(anterior) || (cambio && n(actual) === n(anterior))) {
  console.error(
    `::error::La extensión cambió desde ${ultima} y sigue en la ${actual}. Subí "version" en extension/manifest.json y EXTENSION_ACTUAL en web/index.html.`,
  );
  process.exit(1);
}
console.log(`Extensión ${actual} (en ${ultima} era la ${anterior})`);
