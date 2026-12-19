// Prueba scripts/idioma.js: idioma de avisos reales (si están bajados), textos cortos y mezclados, y el CV de ejemplo.
const fs = require('fs');
const path = require('path');
const { detectarIdioma, IDIOMAS, idiomaValido } = require('../scripts/idioma.js');
let fallas = 0;
const chequear = (desc, ok, detalle = '') => { if (!ok) fallas++; console.log(`${ok ? 'OK  ' : 'FALLA'} ${desc}${ok ? '' : `  ${detalle}`}`); };
const texto = h => h.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');

chequear('aviso corto en español', detectarIdioma('Buscamos un desarrollador con experiencia en C# y conocimientos de SQL para sumarse a nuestro equipo de trabajo.').idioma === 'es');
chequear('aviso corto en inglés', detectarIdioma('We are looking for a developer with experience in C# and strong skills in SQL to join our team. You will work with the product team.').idioma === 'en');
chequear('texto muy corto: no decide', detectarIdioma('C#, .NET, SQL Server').idioma === '');
chequear('página sin texto (se arma con JavaScript): no decide', detectarIdioma('Software Engineer @ Ramp You need to enable JavaScript to run this app.').idioma === '');
chequear('texto mezclado: no decide', detectarIdioma('the team de la empresa and the work en el equipo with the people para los clientes').idioma === '');
chequear('CV de ejemplo en español', detectarIdioma(fs.readFileSync(path.join(__dirname, '..', 'cv_ejemplo.md'), 'utf8')).idioma === 'es');
chequear('oferta de Teamtailor en español', detectarIdioma(texto(fs.readFileSync(path.join(__dirname, 'oferta.html'), 'utf8'))).idioma === 'es');

// Páginas reales (no van al repo): se prueban solo si están bajadas
const ESPERADO = { 'greenhouse.html': 'en', 'lever.html': 'en', 'computrabajo.html': 'es', 'teamtailor.html': 'es' };
for (const [archivo, esp] of Object.entries(ESPERADO)) {
  const ruta = path.join(__dirname, 'ats', archivo);
  if (!fs.existsSync(ruta)) { console.log(`-    ${archivo}: no está bajada, la salteo`); continue; }
  const r = detectarIdioma(texto(fs.readFileSync(ruta, 'utf8')));
  chequear(`${archivo} está en ${esp}`, r.idioma === esp, JSON.stringify(r));
}

chequear('idioma desconocido cae en español', idiomaValido('pt') === 'es' && idiomaValido('en') === 'en');
chequear('los dos idiomas tienen 7 títulos', IDIOMAS.es.titulos.length === 7 && IDIOMAS.en.titulos.length === 7);
chequear('sin guiones largos en las reglas', !JSON.stringify(IDIOMAS).includes('\u2014'));

console.log(fallas ? `\n${fallas} falla(s)` : '\nTodo OK');
process.exit(fallas ? 1 : 0);
