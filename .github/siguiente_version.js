// Calcula la siguiente versión (MAYOR.MENOR.PARCHE) a partir de la última etiqueta vX.Y.Z
// y de los mensajes de commit desde entonces.
//   [mayor], BREAKING CHANGE o "tipo!:"  -> sube MAYOR (cambios que rompen algo)
//   [menor] o "feat:"                    -> sube MENOR (funciones nuevas)
//   cualquier otro                       -> sube PARCHE (arreglos)
// Uso: node .github/siguiente_version.js [auto|mayor|menor|parche]
// Imprime: version=vX.Y.Z, tipo=... y anterior=... (formato de GITHUB_OUTPUT). Sin commits nuevos imprime version=
const { execSync } = require('child_process');

const git = cmd => execSync(`git ${cmd}`, { encoding: 'utf8' }).trim();
const forzado = (process.argv[2] || 'auto').toLowerCase();

function tipoDeCambio(mensajes) {
  if (/\[mayor\]|BREAKING[ -]CHANGE|^\w+(\([^)]*\))?!:/im.test(mensajes)) return 'mayor';
  if (/\[menor\]|^feat(\([^)]*\))?:/im.test(mensajes)) return 'menor';
  return 'parche';
}

function siguiente(anterior, tipo) {
  const [M, m, p] = anterior.slice(1).split('.').map(Number);
  if (tipo === 'mayor') return `v${M + 1}.0.0`;
  if (tipo === 'menor') return `v${M}.${m + 1}.0`;
  return `v${M}.${m}.${p + 1}`;
}

function calcular() {
  const etiquetas = git('tag --list "v*"')
    .split(/\r?\n/)
    .filter(t => /^v\d+\.\d+\.\d+$/.test(t));
  etiquetas.sort((a, b) => {
    const x = a.slice(1).split('.').map(Number);
    const y = b.slice(1).split('.').map(Number);
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
  const anterior = etiquetas.pop();
  if (!anterior) return { version: 'v1.0.0', tipo: 'primera', anterior: '' };
  if (!git(`rev-list ${anterior}..HEAD`)) return { version: '', tipo: 'sin cambios', anterior };
  const tipo = ['mayor', 'menor', 'parche'].includes(forzado) ? forzado : tipoDeCambio(git(`log --format=%B ${anterior}..HEAD`));
  return { version: siguiente(anterior, tipo), tipo, anterior };
}

if (require.main === module) {
  const r = calcular();
  console.log(`version=${r.version}\ntipo=${r.tipo}\nanterior=${r.anterior}`);
}
module.exports = { tipoDeCambio, siguiente };
