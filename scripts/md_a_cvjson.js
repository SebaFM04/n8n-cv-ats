// Convierte un CV en Markdown a cv.json (lo que usan render_pdf.py y render_docx.js).
// Uso: node md_a_cvjson.js cv.md cv.json
const fs = require('fs');
const { mdACv } = require('./md_parser.js');
const [, , entrada, salida] = process.argv;
const { cv } = mdACv(fs.readFileSync(entrada, 'utf8'));
if (!cv.name || !cv.sections.length) {
  console.error('No pude leer el CV: falta el nombre (# Nombre) o las secciones (## SECCION).');
  process.exit(1);
}
fs.writeFileSync(salida, JSON.stringify(cv, null, 1), 'utf8');
console.log(`JSON OK: ${salida} (${cv.sections.length} secciones)`);
