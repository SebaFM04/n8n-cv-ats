// Compara los tres lugares que leen un CV: scripts/md_parser.js, ModeloCv (web/index.html) e importar_cv.py. Cada uno tiene sus reglas
// a propósito, pero tienen que coincidir en qué es un trabajo, un estudio o un proyecto y en qué es una fecha.
// Los dos que leen ofertas (03_ats.js y extension/extraer.js) se comparan en probar_extension.js, que abre el navegador.
// Uso: node pruebas/probar_lectores.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { mdACv } = require('../scripts/md_parser.js');

const RAIZ = path.join(__dirname, '..');
let fallas = 0;
const ver = (nombre, ok, detalle = '') => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${detalle}`}`);
  if (!ok) fallas++;
};

const TITULOS = {
  experiencia: [
    'EXPERIENCIA',
    'EXPERIENCIA LABORAL',
    'EXPERIENCIA PROFESIONAL',
    'TRABAJOS',
    'EMPLEOS',
    'WORK EXPERIENCE',
    'PROFESSIONAL EXPERIENCE',
    'EMPLOYMENT',
    'EMPLOYMENT HISTORY',
    'ANTECEDENTES LABORALES',
  ],
  educacion: ['EDUCACIÓN', 'EDUCACION', 'FORMACIÓN ACADÉMICA', 'FORMACION ACADEMICA', 'EDUCATION', 'FORMACIÓN', 'ESTUDIOS'],
  proyectos: ['PROYECTOS', 'PROYECTOS DESTACADOS', 'PROJECTS'],
  otra: ['PERFIL PROFESIONAL', 'SUMMARY', 'HABILIDADES TÉCNICAS', 'SKILLS', 'IDIOMAS', 'CURSOS Y CERTIFICACIONES'],
};
const FECHAS = ['2024', '08/2025 - 10/2025', '01/2024 - Actualidad', 'Presente', 'en curso', 'present', 'Current', 'in progress'];
const NO_FECHAS = ['título en trámite', 'Buenos Aires'];

// Diferencias que ya estaban: solo el importador reconoce esto. Si arreglás una, sacala de acá (la prueba te lo pide)
const CONOCIDAS = new Set(['EMPLOYMENT', 'EMPLOYMENT HISTORY', 'ANTECEDENTES LABORALES', 'FORMACIÓN', 'ESTUDIOS', 'in progress']);

// ---------- Qué dice cada uno
const html = fs.readFileSync(path.join(RAIZ, 'web', 'index.html'), 'utf8');
const codigo = (html.match(/<script id="modelo-cv">([\s\S]*?)<\/script>/) || [])[1];
if (!codigo) throw new Error('No encontré <script id="modelo-cv"> en web/index.html');
const ModeloCv = new Function(`${codigo}\nreturn ModeloCv;`)();

const archivoPy = path.join(RAIZ, 'python_path.txt');
const PY = fs.existsSync(archivoPy)
  ? fs.readFileSync(archivoPy, 'utf8').trim().replace(/^"|"$/g, '')
  : process.platform === 'win32'
    ? 'python'
    : 'python3';
const importador = JSON.parse(
  execFileSync(
    PY,
    [
      '-c',
      `import json, sys
sys.path.insert(0, sys.argv[1])
import importar_cv as i
titulos, fechas = json.loads(sys.argv[2])
tipo = lambda t: "experiencia" if i.EXPERIENCIA.search(t) else "educacion" if i.EDUCACION.search(t) else "proyectos" if i.PROYECTOS.search(t) else "otra"
print(json.dumps([{t: tipo(t) for t in titulos}, {f: bool(i.FECHA.search(f)) for f in fechas}]))`,
      path.join(RAIZ, 'scripts'),
      JSON.stringify([Object.values(TITULOS).flat(), [...FECHAS, ...NO_FECHAS]]),
    ],
    { encoding: 'utf8' },
  ),
);

const seccion = (titulo, cuerpo) => `# Ana\n\n**Dev**\n\n## ${titulo}\n\n${cuerpo}\n`;
const primero = md => mdACv(md).cv.sections[0][1][0];
// md_parser no dice el tipo de la sección: se ve en cómo lee una entrada. Un proyecto se lee igual en cualquier otra sección
const segunParser = t =>
  primero(seccion(t, '**Uno** | Dos | *2024*'))[0] === 'job'
    ? 'experiencia'
    : primero(seccion(t, '- Dos | **Uno** | *2024*'))[0] === 'edu'
      ? 'educacion'
      : 'otra';
const segunEditor = t => {
  const tipo = ModeloCv.tipoPorTitulo(t);
  return ['experiencia', 'educacion', 'proyectos'].includes(tipo) ? tipo : 'otra';
};
const estudio = f => seccion('EDUCACIÓN', `- Título | **Instituto** | *${f}*`);

const comparar = (que, nombre, dicen, esperado) => {
  const distintos = Object.entries(dicen).filter(([, x]) => x !== esperado);
  const detalle = `esperaba ${esperado}: ${JSON.stringify(dicen)}`;
  if (CONOCIDAS.has(nombre))
    ver(`${que} ${nombre}: diferencia conocida`, distintos.length > 0, 'ya coinciden los tres: sacala de CONOCIDAS');
  else ver(`${que} ${nombre}: ${esperado}`, !distintos.length, detalle);
};
for (const [tipo, titulos] of Object.entries(TITULOS))
  for (const t of titulos)
    comparar(
      'sección',
      t,
      {
        parser: tipo === 'proyectos' && segunParser(t) === 'otra' ? tipo : segunParser(t),
        editor: segunEditor(t),
        importador: importador[0][t],
      },
      tipo,
    );
for (const f of [...FECHAS, ...NO_FECHAS])
  comparar(
    'fecha',
    f,
    {
      parser: primero(estudio(f))[3] !== '',
      editor: !!ModeloCv.mdAModelo(estudio(f)).secciones[0].items[0].fechas,
      importador: importador[1][f],
    },
    FECHAS.includes(f),
  );

console.log(fallas ? `${fallas} falla(s)` : 'Todo OK');
process.exit(fallas ? 1 : 0);
