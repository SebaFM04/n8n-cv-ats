// Arma las notas de una release con los cambios desde la versión anterior.
// Uso: node .github/notas_release.js <version> <tipo> [anterior] [hasta]
//   tipo: mayor | menor | parche | primera.  anterior: etiqueta previa (vacía = desde el primer commit).
//   hasta: hasta qué commit o etiqueta (por defecto HEAD).
// Toma el título de cada commit y sus viñetas ("- ..."), sin las marcas [mayor]/[menor] ni Co-Authored-By.
const { execSync } = require('child_process');

const [version, tipo = 'parche', anterior = '', hasta = 'HEAD'] = process.argv.slice(2);
if (!version) {
  console.error('Falta la versión');
  process.exit(1);
}
const repo = process.env.GITHUB_REPOSITORY || 'SebaFM04/n8n-cv-ats';

const rango = anterior ? `${anterior}..${hasta}` : hasta;
const SEP = '\u0001';
const crudo = execSync(`git log --no-merges --format=%s%n%b${SEP} ${rango}`, { encoding: 'utf8' });

const limpiarTitulo = t =>
  t
    .replace(/\s*\[(mayor|menor|parche)\]\s*/gi, ' ')
    .replace(/^\w+(\([^)]*\))?!?:\s*/, '') // prefijos tipo "feat:" o "fix(web):"
    .trim();

const cambios = crudo
  .split(SEP)
  .map(c => c.trim())
  .filter(Boolean)
  .map(c => {
    const [titulo, ...cuerpo] = c.split(/\r?\n/);
    const vinetas = [];
    for (const linea of cuerpo) {
      if (/^(Co-Authored-By|Signed-off-by):/i.test(linea.trim())) continue;
      if (/^\s*[-*]\s+/.test(linea)) vinetas.push(linea.replace(/^\s*[-*]\s+/, '').trim());
      else if (vinetas.length && /^\s{2,}\S/.test(linea)) vinetas[vinetas.length - 1] += ' ' + linea.trim();
    }
    return { titulo: limpiarTitulo(titulo), vinetas };
  });

const resumen =
  {
    mayor: '**Versión mayor**: trae cambios que pueden romper lo anterior. Leé la lista antes de actualizar.',
    menor: '**Versión menor**: funciones nuevas.',
    parche: '**Parche**: arreglos y mejoras chicas.',
  }[tipo] || '**Primera versión** con numeración MAYOR.MENOR.PARCHE.';

const lineas = [resumen, '', '## Cambios', ''];
for (const c of cambios) {
  lineas.push(`- **${c.titulo}**`);
  for (const v of c.vinetas) lineas.push(`  - ${v}`);
}
if (!cambios.length) lineas.push('- Sin cambios en el código.');
lineas.push(
  '',
  '## Cómo instalarla',
  '',
  '- Si ya lo tenés instalado, se actualiza solo al abrir `iniciar_n8n.bat`.',
  '- Para instalar de cero, bajá `n8n-cv-ats.zip`, descomprimilo y corré `instalar.bat`.',
);
if (anterior) lineas.push('', `**Comparar con ${anterior}:** https://github.com/${repo}/compare/${anterior}...${version}`);
console.log(lineas.join('\n'));
