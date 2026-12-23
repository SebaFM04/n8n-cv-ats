// Prueba el modelo del editor "Mi CV" (el <script id="modelo-cv"> de web/index.html):
// que pasar el CV al formulario y volver a Markdown no cambie nada de lo que sale en el PDF.
// Uso: node pruebas\probar_editor_cv.js
// Con cv_maestro.md (si existe) solo imprime OK o FALLA: nunca muestra su contenido.
const fs = require('fs');
const path = require('path');
const { mdACv } = require('../scripts/md_parser.js');
const T = require('../scripts/textos_node.js').textosDe('es');

const raiz = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(raiz, 'web', 'index.html'), 'utf8');
const codigo = (html.match(/<script id="modelo-cv">([\s\S]*?)<\/script>/) || [])[1];
if (!codigo) { console.log('FALLA no encontré <script id="modelo-cv"> en web/index.html'); process.exit(1); }
const ModeloCv = new Function(`${codigo}\nreturn ModeloCv;`)();

let fallas = 0;
const chequear = (nombre, ok, detalle = '') => { console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${detalle}`}`); if (!ok) fallas++; };
const igualAlPdf = (a, b) => JSON.stringify(mdACv(a)) === JSON.stringify(mdACv(b));

// 1) Ida y vuelta sin pérdidas
for (const [archivo, privado] of [['cv_ejemplo.md', false], ['cv_maestro.md', true]]) {
  const ruta = path.join(raiz, archivo);
  if (!fs.existsSync(ruta)) { console.log(`--    ${archivo} no existe, lo salteo`); continue; }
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
exp.items.unshift({ empresa: 'Nueva Empresa SRL', puesto: 'Desarrollador Jr.', desde: '01/2026', hasta: 'Actualidad', vinetas: ['Desarrollé reportes en SQL Server.'] });
exp.items[1].vinetas.push('Automaticé pruebas con Selenium.');
const hab = m.secciones.find(s => /HABILIDADES/.test(s.titulo));
hab.items.push({ categoria: 'Testing', texto: 'NUnit, Selenium' });
m.noTengo.push('Python: no figura en el CV.');
const editado = ModeloCv.modeloAMd(m);
const { cv, noTengo } = mdACv(editado);
const secExp = cv.sections.find(s => /EXPERIENCIA/.test(s[0]))[1];
chequear('agregar un trabajo', JSON.stringify(secExp[0]) === JSON.stringify(['job', 'Desarrollador Jr.', 'Nueva Empresa SRL', '01/2026 - Actualidad']), JSON.stringify(secExp[0]));
chequear('agregar una viñeta', secExp.some(x => x[0] === 'b' && x[1] === 'Automaticé pruebas con Selenium.'));
chequear('agregar una habilidad', cv.sections.find(s => /HABILIDADES/.test(s[0]))[1].some(x => x[0] === 'kv' && x[1] === 'Testing' && x[2] === 'NUnit, Selenium'));
chequear('agregar algo a "Lo que NO tengo"', noTengo.includes('Python: no figura en el CV.'));
chequear('sin guiones largos en el Markdown generado', !editado.includes('\u2014'));

// 3) Una sección con formato raro queda como texto libre y no pierde nada
const raro = '# Ana\n\n**Dev**\n\n## EXPERIENCIA LABORAL\n\nTexto suelto antes del trabajo.\n\n**Empresa** | Dev | *2024*\n\n- Algo.\n';
const mr = ModeloCv.mdAModelo(raro);
chequear('formato raro queda como texto libre', mr.secciones[0].tipo === 'libre', mr.secciones[0].tipo);
chequear('formato raro no pierde nada', igualAlPdf(raro, ModeloCv.modeloAMd(mr)));

// 4) Faltan datos obligatorios
chequear('avisa si falta el nombre', ModeloCv.problemas(ModeloCv.mdAModelo('## PERFIL\n\nHola\n'), T).some(p => /nombre/.test(p)));
const sinEmpresa = ModeloCv.mdAModelo(base);
sinEmpresa.secciones.find(s => s.tipo === 'experiencia').items.push({ empresa: '', puesto: 'Dev', desde: '', hasta: '', vinetas: [] });
chequear('avisa si un trabajo no tiene empresa', ModeloCv.problemas(sinEmpresa, T).some(p => /sin empresa/.test(p)));

console.log(fallas ? `${fallas} prueba(s) fallaron.` : 'Todo OK.');
process.exit(fallas ? 1 : 0);
