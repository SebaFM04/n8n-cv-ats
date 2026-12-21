// Modo "solo convertir": pasa el CV .md a PDF y DOCX sin cambiar el contenido.
// Modo "regenerar": lo mismo con un CV adaptado que se corrigió a mano, en la carpeta que ya tenía.
const e = $('Obtener entradas').first().json;
const f = $('Preparar CV fuente').first().json;

/*COMANDOS*/
/*COBERTURA*/

const cv = f.cvBase;
const regenerar = e.modo === 'regenerar';
if (regenerar) {
  if (e.idioma !== 'auto') cv.lang = e.idioma;
  // Palabras clave de los metadatos: las que se ven en el CV corregido
  cv.keywords = terminosEn(textoDeCv(cv)).map(t => t.forma).join(', ');
}
const ahora = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
const sello = ahora.slice(0, 10) + '_' + ahora.slice(11, 19).replace(/:/g, '');
const nombreArchivo = slugArchivo(nombrePropio(cv.name));
const carpeta = `${e.proyecto}/salidas/${regenerar ? e.carpeta : `${sello}_CV_convertido`}`;
const base = regenerar ? e.base : `${nombreArchivo}_CV`;
const c = comandos(e.sistema, e.proyecto, carpeta, base);

const resumen = cv.sections.map(([t, items]) => `- ${t}: ${items.length} elemento(s)`).join('\n');
const informe = `# Conversión de CV de Markdown a PDF

**CV fuente:** ${f.origenCv}
**Fecha:** ${sello.replace('_', ' ')}

El contenido no se modificó. Para que lo lean bien los ATS:
- se quitó el formato Markdown (negritas, itálicas, enlaces) y los enlaces quedaron como texto visible;
- las fechas con mes escrito ("Agosto 2026") pasaron a MM/AAAA ("08/2026");
- los guiones largos pasaron a guiones simples;
- el PDF tiene una sola columna, fuentes embebidas y texto seleccionable.

## Lo que se leyó del archivo
- Nombre: ${cv.name}
- Titular: ${cv.headline}
- Contacto: ${cv.contact.join(' / ')}
${resumen}

Si falta algo, revisá que en el .md cada sección empiece con "## " y cada puesto o proyecto sea una línea con **negrita** y partes separadas por " | ".
`;

const respuesta = {
  ok: true, modo: e.modo, informe: regenerar ? '' : informe, nombre: cv.name, secciones: cv.sections.map(([t, items]) => ({ titulo: t, elementos: items.length })),
  carpeta: carpeta.split('/salidas/')[1], carpetaVisible: c.carpetaVisible,
  archivos: nombresArchivos(base),
  // La vista previa se pisa con el mismo nombre: así el navegador no muestra la anterior
  ...(regenerar ? { version: Date.now(), md: aMarkdown(cv), base } : {}),
};
return [{ json: {
  respuesta,
  carpeta, base, comandoMkdir: c.comandoMkdir, comando: c.comando, ats: '-', sospechosos: [],
  mensaje: `CV convertido sin cambios de contenido. Archivos en ${c.carpetaVisible} (PDF, DOCX, TeX, TXT, MD, cv.json e informe.md).`,
  archivos: [
    { nombre: 'cv.json', contenido: JSON.stringify(cv, null, 1), mime: 'application/json' },
    // Al corregir queda el informe de la adaptación
    ...(regenerar ? [] : [{ nombre: 'informe.md', contenido: informe, mime: 'text/markdown' }]),
    ...archivosTexto(cv, base),
  ],
} }];
