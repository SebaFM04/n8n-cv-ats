// Modo "solo convertir": pasa el CV .md a PDF y DOCX sin cambiar el contenido.
// Modo "regenerar": lo mismo con un CV adaptado que se corrigió a mano, en la carpeta que ya tenía.
const e = $('Obtener entradas').first().json;
const f = $('Preparar CV fuente').first().json;

/*TEXTOS*/
const T = textosDe(e.lang);
/*COMANDOS*/
/*COBERTURA*/

const cv = f.cvBase;
const regenerar = e.modo === 'regenerar';
if (regenerar) {
  if (e.idioma !== 'auto') cv.lang = e.idioma;
  // Palabras clave de los metadatos: las que se ven en el CV corregido
  cv.keywords = terminosEn(textoDeCv(cv))
    .map(t => t.forma)
    .join(', ');
}
const ahora = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
const sello = ahora.slice(0, 10) + '_' + ahora.slice(11, 19).replace(/:/g, '');
const nombreArchivo = slugArchivo(nombrePropio(cv.name));
const carpeta = `${e.proyecto}/salidas/${regenerar ? e.carpeta : `${sello}_CV_convertido`}`;
const base = regenerar ? e.base : `${nombreArchivo}_CV`;
const c = comandos(e.sistema, e.proyecto, carpeta, base);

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
