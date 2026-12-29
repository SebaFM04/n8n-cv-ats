// Prueba el modelo del editor "Mi CV" (web/modelo_cv.js):
// que pasar el CV al formulario y volver a Markdown no cambie nada de lo que sale en el PDF.
// Uso: node pruebas\probar_editor_cv.js
// Con cv_maestro.md (si existe) solo imprime OK o FALLA: nunca muestra su contenido.
const fs = require('fs');
const path = require('path');
const { mdACv } = require('../scripts/md_parser.js');
const { ModeloCv } = require('./modelo_cv.js');
const T = require('../scripts/textos_node.js').textosDe('es');

const raiz = path.join(__dirname, '..');

let fallas = 0;
const chequear = (nombre, ok, detalle = '') => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${detalle}`}`);
  if (!ok) fallas++;
};
const igualAlPdf = (a, b) => JSON.stringify(mdACv(a)) === JSON.stringify(mdACv(b));

// 1) Ida y vuelta sin pérdidas
for (const [archivo, privado] of [
  ['cv_ejemplo.md', false],
  ['cv_maestro.md', true],
]) {
  const ruta = path.join(raiz, archivo);
  if (!fs.existsSync(ruta)) {
    console.log(`--    ${archivo} no existe, lo salteo`);
    continue;
  }
  const md = fs.readFileSync(ruta, 'utf8');
  const modelo = ModeloCv.mdAModelo(md);
  const md2 = ModeloCv.modeloAMd(modelo);
  const libres = modelo.secciones.filter(s => s.tipo === 'libre').length;
  chequear(`${archivo}: formulario y vuelta sin cambios en el CV`, igualAlPdf(md, md2), privado ? '(contenido oculto)' : md2.slice(0, 300));
  chequear(`${archivo}: todas las secciones se editan con el formulario`, libres === 0, `${libres} sección(es) quedaron como texto libre`);
  chequear(`${archivo}: guardar dos veces da lo mismo`, ModeloCv.modeloAMd(ModeloCv.mdAModelo(md2)) === md2);
}

// 2) Ediciones típicas desde el formulario
const base = fs.readFileSync(path.join(raiz, 'cv_ejemplo.md'), 'utf8');
const m = ModeloCv.mdAModelo(base);
const exp = m.secciones.find(s => s.tipo === 'experiencia');
exp.items.unshift({
  empresa: 'Nueva Empresa SRL',
  puesto: 'Desarrollador Jr.',
  desde: '01/2026',
  hasta: 'Actualidad',
  vinetas: ['Desarrollé reportes en SQL Server.'],
});
exp.items[1].vinetas.push('Automaticé pruebas con Selenium.');
const hab = m.secciones.find(s => /HABILIDADES/.test(s.titulo));
hab.items.push({ categoria: 'Testing', texto: 'NUnit, Selenium' });
m.noTengo.push('Python: no figura en el CV.');
const editado = ModeloCv.modeloAMd(m);
const { cv, noTengo } = mdACv(editado);
const secExp = cv.sections.find(s => /EXPERIENCIA/.test(s[0]))[1];
chequear(
  'agregar un trabajo',
  JSON.stringify(secExp[0]) === JSON.stringify(['job', 'Desarrollador Jr.', 'Nueva Empresa SRL', '01/2026 - Actualidad']),
  JSON.stringify(secExp[0]),
);
chequear(
  'agregar una viñeta',
  secExp.some(x => x[0] === 'b' && x[1] === 'Automaticé pruebas con Selenium.'),
);
chequear(
  'agregar una habilidad',
  cv.sections.find(s => /HABILIDADES/.test(s[0]))[1].some(x => x[0] === 'kv' && x[1] === 'Testing' && x[2] === 'NUnit, Selenium'),
);
chequear('agregar algo a "Lo que NO tengo"', noTengo.includes('Python: no figura en el CV.'));
chequear('sin guiones largos en el Markdown generado', !editado.includes('\u2014'));

// 3) Una sección con formato raro queda como texto libre y no pierde nada
const raro = '# Ana\n\n**Dev**\n\n## EXPERIENCIA LABORAL\n\nTexto suelto antes del trabajo.\n\n**Empresa** | Dev | *2024*\n\n- Algo.\n';
const mr = ModeloCv.mdAModelo(raro);
chequear('formato raro queda como texto libre', mr.secciones[0].tipo === 'libre', mr.secciones[0].tipo);
chequear('formato raro no pierde nada', igualAlPdf(raro, ModeloCv.modeloAMd(mr)));

// Los mismos datos escritos de otra forma: títulos ###, nombres sin negrita, la institución después del título
const seccion = (titulo, cuerpo) => `# Ana\n\n**Dev**\n\n## ${titulo}\n\n${cuerpo}\n`;
for (const [nombre, md, tipo, esperado] of [
  [
    'trabajo con ###',
    seccion('EXPERIENCIA LABORAL', '### **Empresa** | Dev (remoto) | *08/2025 - 10/2025*\n- Algo.'),
    'experiencia',
    { empresa: 'Empresa', puesto: 'Dev (remoto)', desde: '08/2025', hasta: '10/2025', vinetas: ['Algo.'] },
  ],
  [
    'trabajo con el puesto primero',
    seccion('EXPERIENCIA LABORAL', '### Dev | **Empresa** | *2024 - Actualidad*\n- Algo.'),
    'experiencia',
    { empresa: 'Empresa', puesto: 'Dev', desde: '2024', hasta: 'Actualidad', vinetas: ['Algo.'] },
  ],
  [
    'proyecto con ### y sin negrita',
    seccion('PROYECTOS', '### App de turnos: reservas | C#, SQL Server | *Proyecto personal, 12/2025*\n- Algo.'),
    'proyectos',
    { nombre: 'App de turnos: reservas', contexto: 'Proyecto personal, 12/2025', tecnologias: 'C#, SQL Server', vinetas: ['Algo.'] },
  ],
  [
    'proyecto que es solo un título',
    seccion('PROYECTOS', '### Otros proyectos\n- Algo.\n- Otra cosa.'),
    'proyectos',
    { nombre: 'Otros proyectos', contexto: '', tecnologias: '', vinetas: ['Algo.', 'Otra cosa.'] },
  ],
  [
    'estudio con el título primero',
    seccion('EDUCACIÓN', '- Técnica en Programación (150 h) | **Instituto Ejemplo** | *2022 - 2026 (título en trámite)*'),
    'educacion',
    { institucion: 'Instituto Ejemplo', titulo: 'Técnica en Programación (150 h)', fechas: '2022 - 2026 (título en trámite)' },
  ],
]) {
  const x = ModeloCv.mdAModelo(md);
  const s = x.secciones[0];
  chequear(
    `${nombre}: se edita con el formulario`,
    s.tipo === tipo &&
      s.items.length === 1 &&
      Object.keys(esperado).every(k => JSON.stringify(s.items[0][k]) === JSON.stringify(esperado[k])),
    JSON.stringify(s),
  );
  chequear(`${nombre}: el PDF sale igual`, igualAlPdf(md, ModeloCv.modeloAMd(x)), ModeloCv.modeloAMd(x));
}
// Lo que no se puede ubicar en un campo sigue como texto, sin perder nada
for (const [nombre, md] of [
  ['estudio sin institución en negrita', seccion('EDUCACIÓN', '- Técnica en Programación | Instituto Ejemplo | *2022*')],
  ['trabajo sin empresa en negrita', seccion('EXPERIENCIA LABORAL', '### Dev | Empresa | *2024*\n- Algo.')],
  ['proyecto con dos negritas', seccion('PROYECTOS', '### **App** | **C#** | *2024*\n- Algo.')],
  ['proyecto con negrita a medias', seccion('PROYECTOS', '### **App** de turnos | C#\n- Algo.')],
]) {
  const x = ModeloCv.mdAModelo(md);
  chequear(
    `${nombre}: queda como texto y no pierde nada`,
    x.secciones[0].tipo === 'libre' && igualAlPdf(md, ModeloCv.modeloAMd(x)),
    JSON.stringify(x.secciones[0]),
  );
}

// Contacto: un campo por dato, y en el CV siguen en su renglón
const conContacto =
  '# Ana\n\n**Dev**\n\nCiudad, Provincia\n\n11 0000-0000 | ana@example.com · [linkedin.com/in/ana](https://linkedin.com/in/ana)\n\n## PERFIL\n\nHola.\n';
const mc = ModeloCv.mdAModelo(conContacto);
chequear(
  'contacto: un campo por dato',
  mc.contacto.map(c => `${c.junto ? '+' : ''}${c.texto}`).join(' / ') ===
    'Ciudad, Provincia / 11 0000-0000 / +ana@example.com / +[linkedin.com/in/ana](https://linkedin.com/in/ana)',
  JSON.stringify(mc.contacto),
);
chequear('contacto: el PDF sale igual', igualAlPdf(conContacto, ModeloCv.modeloAMd(mc)), ModeloCv.modeloAMd(mc));
const lineas = c => mdACv(ModeloCv.modeloAMd({ ...mc, contacto: c })).cv.contact;
chequear(
  'contacto: separar y juntar renglones',
  JSON.stringify(
    lineas([
      { texto: 'A', junto: true },
      { texto: 'B', junto: true },
      { texto: 'C', junto: false },
    ]),
  ) === '["A | B","C"]',
);
chequear(
  'contacto: un campo vacío no junta lo que iba separado',
  JSON.stringify(
    lineas([
      { texto: 'A', junto: false },
      { texto: ' ', junto: false },
      { texto: 'B', junto: true },
    ]),
  ) === '["A","B"]',
);

// 4) Faltan datos obligatorios
chequear(
  'avisa si falta el nombre',
  ModeloCv.problemas(ModeloCv.mdAModelo('## PERFIL\n\nHola\n'), T).some(p => /nombre/.test(p)),
);
const sinEmpresa = ModeloCv.mdAModelo(base);
sinEmpresa.secciones.find(s => s.tipo === 'experiencia').items.push({ empresa: '', puesto: 'Dev', desde: '', hasta: '', vinetas: [] });
chequear(
  'avisa si un trabajo no tiene empresa',
  ModeloCv.problemas(sinEmpresa, T).some(p => /sin empresa/.test(p)),
);

// 5) Guardar tarda: lo que se escribe mientras tanto no está guardado
async function guardarMientrasEscribe() {
  const editor = fs.readFileSync(path.join(raiz, 'web', 'editor.js'), 'utf8').replace(/\r\n/g, '\n');
  const de = re => /** @type {RegExpMatchArray} */ (editor.match(re))[0];
  const ed = { modelo: ModeloCv.mdAModelo(base), guardado: base, cargado: true, ocupado: false, version: null };
  const alMandar = 'Primer cambio';
  ed.modelo.titular = alMandar;
  let mandado = '';
  const elemento = { hidden: false, textContent: '', innerHTML: '' };
  const { guardarCv, hayCambios, mdActual } = new Function(
    ...['ModeloCv', 'T', 'TH', 'ed', 'fetch', '$', 'salida', 'api', 'mostrarError', 'actualizarEstadoEditor'],
    `${de(/^const mdActual = .*$/m)}\n${de(/^const hayCambios = .*$/m)}\n${de(/^async function guardarCv[\s\S]*?^}$/m)}
    return { guardarCv, hayCambios, mdActual };`,
  )(
    ModeloCv,
    T,
    T.html,
    ed,
    async (_, { body }) => {
      mandado = body.get('md');
      ed.modelo.titular = 'Lo que escribí mientras guardaba';
      return { json: async () => ({ ok: true, respaldo: '' }) };
    },
    () => elemento,
    () => ({ querySelector: () => elemento }),
    ruta => ruta,
    motivo => chequear('guardar no da error', false, motivo),
    () => {},
  );
  await guardarCv(false);
  chequear('guardar: manda lo que había al tocar el botón', mandado.includes(alMandar));
  chequear('guardar: lo que se escribe mientras tanto figura sin guardar', hayCambios());
  await guardarCv(false);
  chequear('guardar otra vez: ahora sí queda todo guardado', !hayCambios() && ed.guardado === mdActual());
}

guardarMientrasEscribe().then(() => {
  console.log(fallas ? `${fallas} prueba(s) fallaron.` : 'Todo OK.');
  process.exit(fallas ? 1 : 0);
});
