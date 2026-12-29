// El PDF y el DOCX tienen que seguir siendo legibles para un ATS: una columna, sin tablas, imágenes ni encabezados de página, fuentes con sus
// letras adentro, texto que se puede extraer en el orden en que se lee, y títulos de sección marcados. Se abren los archivos generados y se mira.
// Uso: node pruebas/probar_salidas.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { mdACv } = require('../scripts/md_parser.js');
const { aTexto } = require('../scripts/cv_a_texto.js');
const { python, ANA, RAIZ } = require('./correr_flujo.js');
const { ver, iguales, bug, fin } = require('./comprobar.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv salidas '));
const correr = (programa, ...args) => execFileSync(programa, args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
const script = n => path.join(RAIZ, 'scripts', n);
function generar(nombre, cv) {
  const f = ext => path.join(dir, `${nombre}.${ext}`);
  fs.writeFileSync(f('json'), JSON.stringify(cv));
  correr(python(), script('render_pdf.py'), f('json'), f('pdf'));
  correr(process.execPath, script('render_docx.js'), f('json'), f('docx'));
  const leer = ext => JSON.parse(correr(python(), path.join(__dirname, 'leer_salida.py'), f(ext)));
  return { pdf: leer('pdf'), docx: leer('docx'), vista: correr(python(), script('vista_pdf.py'), f('pdf')).trim() };
}
// Las palabras en orden, sin las viñetas ni el corte de renglones: es lo que lee un ATS
const enOrden = t =>
  t
    .replace(/^- /gm, '')
    .replace(/[•\s\ufffe]+/g, ' ')
    .trim();

const cv = /** @type {any} */ (mdACv(ANA).cv);
// Cosas que suelen romper un archivo: símbolos de XML, acentos, comillas, un trabajo sin empresa y una sección con un título raro
/** @type {any} */
const dificil = {
  name: 'ÑANDÚ & O’BRIEN <JR>',
  headline: 'C++ / C# & "R" | 100 % remoto',
  contact: ['nandu_o.brien@example.com | example.com/a?b=1&c=2'],
  lang: 'en',
  keywords: 'C++, R&D',
  sections: [
    [
      'WORK EXPERIENCE',
      [
        ['job', 'Dev <Sr>', '', ''],
        ['b', 'if (a < b && c > d) { return "ok"; }'],
        ['job', 'QA', 'A & B', '2020 - 2021'],
      ],
    ],
    [
      'PROJECTS',
      [
        ['proj', 'Uno', ''],
        ['b', '¿Qué? ¡Sí! Über, façade, 10 €'],
      ],
    ],
    [
      'EDUCATION',
      [
        ['edu', 'Título', '', '2019'],
        ['kv', 'Idioma', 'español'],
      ],
    ],
  ],
};
// Un CV de varias páginas
const largo = {
  ...cv,
  sections: [
    [
      'EXPERIENCIA',
      Array.from({ length: 30 }, (_, i) => [
        ['job', `Puesto ${i}`, `Empresa ${i}`, `20${10 + i}`],
        ...Array.from({ length: 4 }, (_, j) => [
          'b',
          `Tarea ${i}.${j} ${'con bastante texto para ocupar el renglón entero '.repeat(3).trim()}`,
        ]),
      ]).flat(),
    ],
    ['EDUCACIÓN', [['edu', 'Título', 'Lugar', '2009']]],
  ],
};

try {
  for (const [nombre, x] of Object.entries({ ejemplo: cv, dificil, largo })) {
    const { pdf, docx, vista } = generar(nombre, x);
    const esperado = enOrden(aTexto(x));

    // PDF
    const texto = enOrden(pdf.paginas.map(p => p.texto).join('\n'));
    iguales(`${nombre} PDF: todo el texto se extrae, en orden`, texto, esperado);
    ver(
      `${nombre} PDF: solo texto y líneas, sin imágenes`,
      pdf.paginas.every(p => p.tipos.every(t => t === 1 || t === 2)),
      JSON.stringify(pdf.paginas.map(p => p.tipos)),
    );
    ver(
      `${nombre} PDF: las fuentes van adentro y con Unicode`,
      pdf.embebidas > 0 && pdf.embebidas === pdf.unicode,
      `${pdf.embebidas} embebidas, ${pdf.unicode} con Unicode`,
    );
    bug(`${nombre} PDF: las viñetas usan Helvetica, que no va adentro del archivo`, pdf.letras_sin_incluir, ['•']);
    ver(
      `${nombre} PDF: hojas A4`,
      pdf.paginas.every(p => p.tamano.join() === '595,842'),
    );
    const m = pdf.metadatos;
    iguales(
      `${nombre} PDF: metadatos`,
      [m.Title, m.Author, m.Subject, m.Keywords],
      [`${x.name} - CV`, x.name, x.lang === 'en' ? 'Resume' : 'Currículum Vitae', x.keywords],
    );
    iguales(`${nombre} PDF: una imagen de vista previa por página`, vista, `PAGINAS: ${pdf.paginas.length}`);

    // DOCX
    iguales(`${nombre} DOCX: todo el texto se extrae, en orden`, enOrden(docx.parrafos.map(p => p.texto).join('\n')), esperado);
    iguales(`${nombre} DOCX: sin tablas, imágenes, columnas ni encabezados de página`, [docx.raro, docx.archivos_raros], [[], []]);
    iguales(
      `${nombre} DOCX: los títulos de sección son títulos de Word`,
      docx.parrafos.filter(p => p.estilo === 'Heading1').map(p => p.texto),
      x.sections.map(s => s[0]),
    );
    iguales(
      `${nombre} DOCX: las viñetas son viñetas de Word`,
      docx.parrafos.filter(p => p.vineta).map(p => p.texto),
      x.sections.flatMap(s => s[1].filter(i => i[0] === 'b').map(i => i[1])),
    );
    iguales(`${nombre} DOCX: una sola fuente, que está en cualquier PC`, docx.fuentes, ['Arial']);
    iguales(`${nombre} DOCX: metadatos`, docx.metadatos, {
      title: `${x.name} - CV`,
      subject: x.lang === 'en' ? 'Resume' : 'Currículum Vitae',
      creator: x.name,
      ...(x.keywords ? { keywords: x.keywords } : {}), // vacías, Word no las guarda
    });
    if (nombre === 'ejemplo') iguales('ejemplo PDF: entra en una página', pdf.paginas.length, 1);
    if (nombre === 'largo') ver('largo PDF: ocupa varias páginas', pdf.paginas.length > 3, pdf.paginas.length);
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
fin();
