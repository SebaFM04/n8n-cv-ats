// Pasa cv.json (el contrato de los renderizadores) a Markdown, texto plano y LaTeX.
// Lo usan los nodos "Validar respuesta" y "Convertir MD sin cambios" (se inyecta con /*COMANDOS*/) y pruebas\probar_formatos.js.
// Sin dependencias: corre dentro del sandbox del nodo Code.
// - aMarkdown: el Markdown que entiende md_parser.js (mdACv(aMarkdown(cv)) da el mismo cv). Sirve como CV maestro.
// - aTexto: texto plano para pegar en los formularios de los portales. importar_cv.py lo vuelve a leer.
// - aTex: LaTeX de una columna, apto para ATS. Usa macros \cvjob, \cvproj, \cvedu y \cvkv para que se pueda volver a importar.

// Un mail, un teléfono o un enlace. La misma regla que esContacto en md_parser.js
const ES_CONTACTO = /[^\s@]+@[^\s@]+\.[a-z]{2,}|https?:\/\/|www\.|(linkedin|github|gitlab)\.com|\+\s*\d[\d\s().-]{6,}|(\d[\s().-]*){10,}/i;

function aMarkdown(cv) {
  const l = [`# ${cv.name || ''}`, ''];
  if (cv.headline) l.push(cv.headline, '');
  const contacto = [...(cv.contact || [])];
  // Sin titular, el primer renglón tiene que verse como contacto para md_parser: "CABA" solo se leería como titular
  if (!cv.headline) while (contacto.length > 1 && !ES_CONTACTO.test(contacto[0])) contacto.splice(0, 2, `${contacto[0]} | ${contacto[1]}`);
  for (const c of contacto) l.push(c, '');
  for (const [titulo, items] of cv.sections || []) {
    l.push(`## ${titulo}`, '');
    let anterior = '';
    for (const it of items) {
      const [k] = it;
      // Las viñetas van pegadas; todo lo demás, separado por una línea en blanco
      if (anterior && !(k === 'b' && ['b', 'job', 'proj'].includes(anterior)) && !(['kv', 'edu'].includes(k) && anterior === k)) l.push('');
      if (k === 'p') l.push(it[1]);
      else if (k === 'kv') l.push(`- **${it[1]}:** ${it[2]}`);
      else if (k === 'b') l.push(`- ${it[1]}`);
      else if (k === 'job')
        l.push(
          '### ' +
            [
              it[2]
                ? partes(it[2])
                    .map(x => `**${x}**`)
                    .join(' | ')
                : '',
              it[1],
              it[3] ? `*${it[3]}*` : '',
            ]
              .filter(Boolean)
              .join(' | '),
        );
      else if (k === 'proj') l.push('### ' + [it[1], ...partes(it[2]).map(x => `*${x}*`)].filter(Boolean).join(' | '));
      else if (k === 'edu')
        l.push('- ' + [it[1], ...partes(it[2]).map(x => `**${x}**`), it[3] ? `*${it[3]}*` : ''].filter(Boolean).join(' | '));
      anterior = k;
    }
    l.push('');
  }
  return (
    l
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  );
}

const partes = s =>
  String(s || '')
    .split(/\s+\|\s+/)
    .filter(Boolean);

function aTexto(cv) {
  const l = [cv.name || ''];
  if (cv.headline) l.push(cv.headline);
  l.push(...(cv.contact || []));
  for (const [titulo, items] of cv.sections || []) {
    l.push('', String(titulo).toUpperCase());
    for (const it of items) {
      const [k] = it;
      if (k === 'p') l.push(it[1]);
      else if (k === 'kv') l.push(`${it[1]}: ${it[2]}`);
      else if (k === 'b') l.push(`- ${it[1]}`);
      else if (k === 'job') l.push('', it[1], [it[2], it[3]].filter(Boolean).join(' | '));
      else if (k === 'proj') l.push('', it[1], ...(it[2] ? [it[2]] : []));
      else if (k === 'edu') l.push([it[1], it[2], it[3]].filter(Boolean).join(' | '));
    }
  }
  return (
    l
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  );
}

// Caracteres especiales de LaTeX
const escTex = s =>
  String(s || '')
    .replace(/\\/g, '\u0000')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}')
    .replace(/\u0000/g, '\\textbackslash{}')
    .replace(/\s*\|\s*/g, ' \\textbar{} ');

// Direcciones web y mails del contacto: enlace con el mismo texto visible
const escUrl = s => String(s).replace(/([%#\\])/g, '\\$1');
function contactoTex(linea) {
  return String(linea)
    .split(/(\s+\|\s+)/)
    .map(t => {
      if (/^\s+\|\s+$/.test(t)) return ' \\textbar{} ';
      const x = t.trim();
      if (/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(x)) return `\\href{mailto:${escUrl(x)}}{${escTex(x)}}`;
      if (/^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(x) && !/^\d/.test(x))
        return `\\href{${/^https?:/.test(x) ? '' : 'https://'}${escUrl(x)}}{${escTex(x)}}`;
      return escTex(t);
    })
    .join('');
}

function aTex(cv) {
  const l = [
    '% CV generado por n8n-ats-Passthrough. Compilalo con pdflatex (por ejemplo en Overleaf).',
    '% Una columna, sin tablas ni imágenes: apto para ATS. Las macros \\cv... permiten volver a importarlo.',
    '\\documentclass[10pt,a4paper]{article}',
    '\\usepackage[T1]{fontenc}',
    '\\usepackage[utf8]{inputenc}',
    '\\usepackage{lmodern}',
    '\\usepackage[margin=1.8cm]{geometry}',
    '\\usepackage[hidelinks]{hyperref}',
    '\\usepackage{enumitem}',
    '\\ifdefined\\pdfgentounicode\\input{glyphtounicode}\\pdfgentounicode=1\\fi',
    '\\setlist[itemize]{leftmargin=1.2em,itemsep=1pt,topsep=2pt}',
    '\\setlength{\\parindent}{0pt}',
    '\\pagestyle{empty}',
    '\\newcommand{\\cvjob}[2]{\\par\\medskip\\textbf{#1}\\par #2\\par}',
    '\\newcommand{\\cvproj}[2]{\\par\\medskip\\textbf{#1}\\par\\textit{#2}\\par}',
    '\\newcommand{\\cvedu}[3]{\\par\\smallskip\\textbf{#1} #2 #3\\par}',
    '\\newcommand{\\cvkv}[2]{\\par\\textbf{#1:} #2\\par}',
    `\\hypersetup{pdftitle={${escTex(cv.name)} - CV},pdfsubject={${cv.lang === 'en' ? 'Resume' : 'Curriculum Vitae'}}}`,
    '\\begin{document}',
    '\\begin{center}',
    `{\\LARGE\\textbf{${escTex(cv.name)}}}\\\\[3pt]`,
  ];
  if (cv.headline) l.push(`${escTex(cv.headline)}\\\\`);
  for (const c of cv.contact || []) l.push(`${contactoTex(c)}\\\\`);
  l.push('\\end{center}');
  for (const [titulo, items] of cv.sections || []) {
    l.push('', `\\section*{${escTex(titulo)}}`);
    let lista = false;
    const cerrar = () => {
      if (lista) {
        l.push('\\end{itemize}');
        lista = false;
      }
    };
    for (const it of items) {
      const [k] = it;
      if (k === 'b') {
        if (!lista) {
          l.push('\\begin{itemize}');
          lista = true;
        }
        l.push(`  \\item ${escTex(it[1])}`);
        continue;
      }
      cerrar();
      const sep = (a, b) => [a, b].filter(Boolean).map(escTex).join(' \\textbar{} ');
      if (k === 'p') l.push(`${escTex(it[1])}\\par`);
      else if (k === 'kv') l.push(`\\cvkv{${escTex(it[1])}}{${escTex(it[2])}}`);
      else if (k === 'job') l.push(`\\cvjob{${escTex(it[1])}}{${sep(it[2], it[3])}}`);
      else if (k === 'proj') l.push(`\\cvproj{${escTex(it[1])}}{${escTex(it[2])}}`);
      else if (k === 'edu')
        l.push(`\\cvedu{${escTex(it[1])}}{${it[2] ? '\\textbar{} ' + escTex(it[2]) : ''}}{${it[3] ? '\\textbar{} ' + escTex(it[3]) : ''}}`);
    }
    cerrar();
  }
  l.push('', '\\end{document}');
  return l.join('\n') + '\n';
}

// assemble.py busca esta línea entera para sacarla al pegar el archivo en los nodos
// prettier-ignore
if (typeof module !== 'undefined') module.exports = { aMarkdown, aTexto, aTex, escTex };
