// Comandos de sistema para crear la carpeta y generar PDF y DOCX. El programa corre solo en Windows
function comandos(proyecto, carpeta, base) {
  const w = rutaWindows(carpeta);
  return {
    comandoMkdir: `if not exist "${w}" mkdir "${w}"`,
    comando: `"${rutaWindows(proyecto)}\\render.bat" "${w}\\cv.json" "${w}\\${base}.pdf" "${w}\\${base}.docx"`,
    carpetaVisible: w,
  };
}
const slugArchivo = s =>
  sinAcentos(s)
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
const nombrePropio = s =>
  String(s || '')
    .toLowerCase()
    .replace(/(^|\s)\S/g, c => c.toUpperCase());

// Nombres de los archivos de una corrida y los formatos de texto (MD, TXT, TeX) que salen de cv.json (scripts/cv_a_texto.js)
const nombresArchivos = base => ({
  pdf: `${base}.pdf`,
  docx: `${base}.docx`,
  md: `${base}.md`,
  txt: `${base}.txt`,
  tex: `${base}.tex`,
  informe: 'informe.md',
  json: 'cv.json',
});
const archivosTexto = (cv, base) => [
  { nombre: `${base}.md`, contenido: aMarkdown(cv), mime: 'text/markdown' },
  { nombre: `${base}.txt`, contenido: aTexto(cv), mime: 'text/plain' },
  { nombre: `${base}.tex`, contenido: aTex(cv), mime: 'application/x-tex' },
];
