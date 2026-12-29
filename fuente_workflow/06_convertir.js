// Modo "solo convertir": pasa el CV .md a PDF y DOCX sin cambiar el contenido.
// Modo "regenerar": lo mismo con un CV adaptado que se corrigió a mano, en la carpeta que ya tenía.
const e = $('Obtener entradas').first().json;
const f = $('Preparar CV fuente').first().json;

/*TEXTOS*/
const T = textosDe(e.lang);
/*COMUNES*/
/*COMANDOS*/
/*COBERTURA*/
/*IDIOMA*/

const cv = f.cvBase;
const regenerar = e.modo === 'regenerar';
// Con esto los datos del PDF y del DOCX salen en el idioma del CV
cv.lang = regenerar && e.idioma !== 'auto' ? e.idioma : detectarIdioma(f.fuenteTexto).idioma || 'es';
if (regenerar) {
  // Palabras clave de los metadatos: las que se ven en el CV corregido
  cv.keywords = terminosEn(textoDeCv(cv))
    .map(t => t.forma)
    .join(', ');
}
const sello = selloLocal(new Date());
const nombreArchivo = slugArchivo(nombrePropio(cv.name));
const carpeta = `${e.proyecto}/salidas/${regenerar ? e.carpeta : `${sello}_CV_convertido`}`;
const base = regenerar ? e.base : `${nombreArchivo}_CV`;
const c = comandos(e.proyecto, carpeta, base);

const resumen = cv.sections.map(([t, items]) => `- ${t}: ${T('informe.elementos', { n: items.length })}`).join('\n');
const informe = `# ${T('informe.titulo_convertir')}

**${T('informe.cv_fuente')}:** ${f.origenCv}
**${T('informe.fecha')}:** ${sello.replace('_', ' ')}

${T('informe.conv_intro')}
- ${T('informe.conv_1')}
- ${T('informe.conv_2')}
- ${T('informe.conv_3')}
- ${T('informe.conv_4')}

## ${T('informe.conv_leido')}
- ${T('editor.nombre')}: ${cv.name}
- ${T('editor.titular')}: ${cv.headline}
- ${T('informe.contacto')}: ${cv.contact.join(' / ')}
${resumen}

${T('informe.conv_pie')}
`;

const respuesta = {
  ok: true,
  modo: e.modo,
  informe: regenerar ? '' : informe,
  nombre: cv.name,
  secciones: cv.sections.map(([t, items]) => ({ titulo: t, elementos: items.length })),
  carpeta: carpeta.split('/salidas/')[1],
  carpetaVisible: c.carpetaVisible,
  archivos: nombresArchivos(base),
  // La vista previa se pisa con el mismo nombre: así el navegador no muestra la anterior
  ...(regenerar ? { version: Date.now(), md: aMarkdown(cv), base } : {}),
};
return [
  {
    json: {
      respuesta,
      carpeta,
      base,
      comandoMkdir: c.comandoMkdir,
      comando: c.comando,
      ats: '-',
      sospechosos: [],
      archivos: [
        { nombre: 'cv.json', contenido: JSON.stringify(cv, null, 1), mime: 'application/json' },
        // Al corregir queda el informe de la adaptación
        ...(regenerar ? [] : [{ nombre: 'informe.md', contenido: informe, mime: 'text/markdown' }]),
        ...archivosTexto(cv, base),
      ],
    },
  },
];
