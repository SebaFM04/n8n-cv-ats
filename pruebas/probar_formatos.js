// Prueba los formatos del CV: exportar (MD, TXT, TeX, PDF, DOCX), vista previa e importar sin IA.
// Uso: node pruebas\probar_formatos.js
// Con cv_ejemplo.md compara exacto; si existe cv_maestro.md lo prueba también, pero solo imprime OK o FALLA (sin datos).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { mdACv } = require('../scripts/md_parser.js');
const { aMarkdown, aTexto, aTex, escTex } = require('../scripts/cv_a_texto.js');

const RAIZ = path.join(__dirname, '..');
let fallas = 0;
const chequear = (desc, ok, detalle = '') => {
  if (!ok) fallas++;
  console.log(`${ok ? 'OK  ' : 'FALLA'} ${desc}${ok || !detalle ? '' : `  ${detalle}`}`);
};

const archivoPy = path.join(RAIZ, 'python_path.txt');
const PY = fs.existsSync(archivoPy)
  ? fs.readFileSync(archivoPy, 'utf8').trim().replace(/^"|"$/g, '')
  : process.platform === 'win32'
    ? 'python'
    : 'python3';
const py = (...args) => execFileSync(PY, args, { encoding: 'utf8' });
const importar = f => JSON.parse(py(path.join(RAIZ, 'scripts', 'importar_cv.py'), f));

// Palabras de un CV, para ver que al importar no aparezca nada que no estaba
const palabras = cv =>
  new Set(
    aTexto(cv)
      .toLowerCase()
      .normalize('NFC')
      .match(/[\p{L}\p{N}#+.]+/gu)
      .map(w => w.replace(/\.+$/, ''))
      .filter(Boolean),
  );
const nuevas = (orig, imp) => {
  const o = palabras(orig);
  return [...palabras(imp)].filter(w => !o.has(w));
};
const vinetas = cv => cv.sections.flatMap(([, items]) => items.filter(i => i[0] === 'b').map(i => i[1]));

chequear(
  'TeX escapa caracteres especiales',
  escTex('R&D 100% #1 a_b $5 {x}') === 'R\\&D 100\\% \\#1 a\\_b \\$5 \\{x\\}',
  escTex('R&D 100% #1 a_b $5 {x}'),
);

function probar(nombre, md, privado) {
  const det = (a, b) => (privado ? '' : `${a} / ${b}`);
  const cv = mdACv(md).cv;
  chequear(`${nombre}: MD ida y vuelta exacta`, JSON.stringify(mdACv(aMarkdown(cv)).cv) === JSON.stringify(cv));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-formatos-'));
  try {
    const f = ext => path.join(dir, `cv.${ext}`);
    fs.writeFileSync(f('json'), JSON.stringify(cv));
    fs.writeFileSync(f('txt'), aTexto(cv));
    fs.writeFileSync(f('tex'), aTex(cv));
    py(path.join(RAIZ, 'scripts', 'render_pdf.py'), f('json'), f('pdf'));
    execFileSync('node', [path.join(RAIZ, 'scripts', 'render_docx.js'), f('json'), f('docx')]);
    const vista = py(path.join(RAIZ, 'scripts', 'vista_pdf.py'), f('pdf'));
    const n = Number((vista.match(/PAGINAS: (\d+)/) || [])[1]);
    chequear(`${nombre}: vista previa del PDF`, n >= 1 && fs.existsSync(path.join(dir, 'cv_p1.png')), vista.trim());

    for (const ext of ['tex', 'txt', 'docx', 'pdf']) {
      const r = importar(f(ext));
      if (!r.ok) {
        chequear(`${nombre}: importar ${ext}`, false, r.message);
        continue;
      }
      const imp = mdACv(r.md).cv;
      const exacto = JSON.stringify(imp) === JSON.stringify(cv);
      if (['tex', 'txt', 'docx'].includes(ext)) chequear(`${nombre}: importar ${ext} vuelve exacto`, exacto, privado ? '' : `\n${r.md}`);
      const sobran = nuevas(cv, imp);
      chequear(
        `${nombre}: importar ${ext} no agrega palabras`,
        !sobran.length,
        privado ? `${sobran.length} palabra(s)` : sobran.join(', '),
      );
      chequear(
        `${nombre}: importar ${ext} mantiene nombre y secciones`,
        imp.name === cv.name && cv.sections.every(([t]) => imp.sections.some(([u]) => u === t)),
        det(imp.name, imp.sections.map(s => s[0]).join(', ')),
      );
      const vi = new Set(vinetas(imp));
      const faltan = vinetas(cv).filter(v => !vi.has(v));
      chequear(
        `${nombre}: importar ${ext} conserva las viñetas`,
        !faltan.length,
        privado ? `${faltan.length} distinta(s)` : faltan.join(' // '),
      );
      const texto = aTexto(imp);
      const empresas = cv.sections.flatMap(([, items]) => items.filter(i => i[0] === 'job').map(i => i[2]));
      chequear(
        `${nombre}: importar ${ext} conserva empresas y fechas`,
        empresas.every(e => texto.includes(e)) && (aTexto(cv).match(/\d{2}\/\d{4}/g) || []).every(d => texto.includes(d)),
      );
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

probar('CV de ejemplo', fs.readFileSync(path.join(RAIZ, 'cv_ejemplo.md'), 'utf8'), false);
const maestro = path.join(RAIZ, 'cv_maestro.md');
if (fs.existsSync(maestro)) probar('tu CV', fs.readFileSync(maestro, 'utf8'), true);

// Formatos que no son del proyecto: un .tex genérico y un .txt escrito a mano
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-otros-'));
try {
  const tex = path.join(dir, 'otro.tex');
  fs.writeFileSync(
    tex,
    String.raw`\documentclass{article}\begin{document}
{\Large \textbf{Ana Prueba}}\\ Desarrolladora Backend\\ ana@example.com
\section{Experiencia}
\textbf{Desarrolladora Java} \hfill Empresa Uno\\
\begin{itemize}\item Microservicios con Spring Boot y PostgreSQL.\item Revisi\'on de c\'odigo.\end{itemize}
\section{Educaci\'on}
Ingenier\'ia en Sistemas | UTN | 2018 - 2023
\end{document}`,
  );
  let r = importar(tex);
  const otro = r.ok && mdACv(r.md).cv;
  chequear(
    'TeX genérico: nombre, secciones y acentos',
    otro &&
      otro.name === 'Ana Prueba' &&
      otro.sections.map(s => s[0]).join() === 'EXPERIENCIA,EDUCACIÓN' &&
      r.md.includes('Revisión de código.'),
    r.ok ? r.md : r.message,
  );
  const txt = path.join(dir, 'otro.txt');
  fs.writeFileSync(
    txt,
    'Pedro Prueba\nQA Analyst\n\nExperience\nQA Analyst\nEmpresa Dos | 01/2024 - Present\n• Manual testing with Jira.\n\nSkills\nTools: Jira, Postman\n',
  );
  r = importar(txt);
  const t = r.ok && mdACv(r.md).cv;
  chequear(
    'TXT a mano: trabajo, viñeta y habilidades',
    t &&
      JSON.stringify(t.sections) ===
        JSON.stringify([
          [
            'EXPERIENCE',
            [
              ['job', 'QA Analyst', 'Empresa Dos', '01/2024 - Present'],
              ['b', 'Manual testing with Jira.'],
            ],
          ],
          ['SKILLS', [['kv', 'Tools', 'Jira, Postman']]],
        ]),
    r.ok ? JSON.stringify(t.sections) : r.message,
  );
  fs.writeFileSync(path.join(dir, 'roto.docx'), 'no es un zip');
  r = importar(path.join(dir, 'roto.docx'));
  chequear('un .docx roto da un error claro', !r.ok && /dañado/.test(r.message), JSON.stringify(r));
  fs.writeFileSync(path.join(dir, 'x.exe'), 'x');
  r = importar(path.join(dir, 'x.exe'));
  chequear('un formato no soportado da error', !r.ok, JSON.stringify(r));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodo OK');
process.exit(fallas ? 1 : 0);
