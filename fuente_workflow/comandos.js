// Comandos de sistema para crear la carpeta y generar PDF y DOCX
function comandos(sistema, proyecto, carpeta, base) {
  const pdf = `${carpeta}/${base}.pdf`;
  const docx = `${carpeta}/${base}.docx`;
  const win = p => p.replace(/\//g, '\\');
  if (sistema === 'windows') {
    return {
      comandoMkdir: `if not exist "${win(carpeta)}" mkdir "${win(carpeta)}"`,
      comando: `"${win(proyecto)}\\render.bat" "${win(carpeta)}\\cv.json" "${win(pdf)}" "${win(docx)}"`,
      carpetaVisible: win(carpeta),
    };
  }
  return {
    comandoMkdir: `mkdir -p "${carpeta}"`,
    comando: `sh "${proyecto}/render.sh" "${carpeta}/cv.json" "${pdf}" "${docx}"`,
    carpetaVisible: carpeta,
  };
}
const slugArchivo = s =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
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
