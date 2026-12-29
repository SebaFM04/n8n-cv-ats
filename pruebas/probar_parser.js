// Captura qué entiende hoy scripts/md_parser.js de cada forma de escribir un CV en Markdown. De acá sale todo: el PDF, el pedido a Claude y el
// control anti-invento. Que los tres lectores de CV coincidan entre sí lo mira probar_lectores.js; la ida y vuelta de los formatos, probar_formatos.js.
// Uso: node pruebas/probar_parser.js
const { mdACv } = require('../scripts/md_parser.js');
const { aMarkdown } = require('../scripts/cv_a_texto.js');
const { iguales, bug, fin } = require('./comprobar.js');

const CABECERA = '# Ana Prueba\n\nDesarrolladora\n\nana@example.com\n\n';
const secciones = cuerpo => /** @type {any[]} */ (mdACv(CABECERA + cuerpo).cv.sections);
const items = (titulo, cuerpo) => secciones(`## ${titulo}\n\n${cuerpo}`)[0][1];
const cabecera = md => {
  const { name, headline, contact } = mdACv(md).cv;
  return [name, headline, contact];
};

// ---------- Nombre, titular y contacto
iguales(
  'cabecera: nombre, titular y contacto',
  cabecera('# **Ana**\n\n*Dev Jr.*\n\nCABA\n\na@b.com · [LinkedIn](https://www.linkedin.com/in/ana/)\n\n## X\n\n- y'),
  ['Ana', 'Dev Jr.', ['CABA', 'a@b.com | linkedin.com/in/ana']],
);
iguales('cabecera: lo que hay antes del nombre no cuenta', cabecera('Notas mías\n\n# Ana\n\nDev\n'), ['Ana', 'Dev', []]);
iguales('cabecera: una línea de guiones no es contacto', cabecera('# Ana\n\nDev\n\n---\n\nCABA\n\n## X\n\n- y'), ['Ana', 'Dev', ['CABA']]);
iguales('sin "# Nombre" no lee nada', mdACv('Ana\n\n## EXPERIENCIA\n\n- algo').cv, {
  name: '',
  headline: '',
  contact: [],
  sections: [],
  keywords: '',
});
iguales('vacío', mdACv('').cv, { name: '', headline: '', contact: [], sections: [], keywords: '' });
iguales(
  'con fin de línea de Windows lee lo mismo',
  mdACv(`${CABECERA}## X\n\n- uno\n- dos\n`.replace(/\n/g, '\r\n')).cv,
  mdACv(`${CABECERA}## X\n\n- uno\n- dos\n`).cv,
);
bug('sin titular, la primera línea de contacto pasa a ser el titular', cabecera('# Ana\n\nana@example.com\n\nCABA\n\n## X\n\n- y'), [
  'Ana',
  'ana@example.com',
  ['CABA'],
]);
const sinTitular = { name: 'Ana', headline: '', contact: ['ana@example.com', 'CABA'], sections: [['X', [['b', 'y']]]], keywords: '' };
bug('y al guardar un CV sin titular y volver a leerlo, cambia', cabecera(aMarkdown(sinTitular)), ['Ana', 'ana@example.com', ['CABA']]);
bug('un archivo en "UTF-8 con BOM" se lee vacío', cabecera('\ufeff' + CABECERA), ['', '', []]);

// ---------- Trabajos
const trabajo = l => items('EXPERIENCIA LABORAL', l);
const DEV = ['job', 'Dev', 'Acme', '01/2024 - 02/2025'];
iguales('trabajo: empresa en negrita, puesto y fechas', trabajo('**Acme** | Dev | *Enero 2024 – Febrero 2025*'), [DEV]);
iguales('trabajo: con ###', trabajo('### **Acme** | Dev | *01/2024 - 02/2025*'), [DEV]);
iguales('trabajo: en otro orden', trabajo('### Dev | **Acme** | *01/2024 - 02/2025*'), [DEV]);
iguales('trabajo: fechas sin itálica', trabajo('**Acme** | Dev | 01/2024 - 02/2025'), [DEV]);
iguales('trabajo: actual', trabajo('**Acme** | Dev | *Marzo 2025 - Actualidad*'), [['job', 'Dev', 'Acme', '03/2025 - Actualidad']]);
iguales('trabajo: sin fechas', trabajo('**Acme** | Dev'), [['job', 'Dev', 'Acme', '']]);
iguales('trabajo: solo la empresa', trabajo('**Acme**'), [['job', 'Acme', '', '']]);
iguales('trabajo: con ubicación', trabajo('**Acme** | Dev | CABA | *2024*'), [['job', 'Dev | CABA', 'Acme', '2024']]);
iguales('trabajo: un año en el nombre de la empresa no es la fecha', trabajo('**Estudio 2000** | Dev | *2024*'), [
  ['job', 'Dev', 'Estudio 2000', '2024'],
]);
bug(
  'trabajo: un puesto que termina en un año pasa a la fecha, y la empresa queda como puesto',
  trabajo('**Acme** | Pasante 2023 | *01/2024 - 02/2025*'),
  [['job', 'Acme', '', 'Pasante 2023 | 01/2024 - 02/2025']],
);
iguales('trabajo: viñetas y texto debajo', trabajo('**Acme** | Dev | *2024*\n\n- Uno\n* Dos\n+ Tres\n\nUn párrafo\nen dos renglones'), [
  ['job', 'Dev', 'Acme', '2024'],
  ['b', 'Uno'],
  ['b', 'Dos'],
  ['b', 'Tres'],
  ['p', 'Un párrafo en dos renglones'],
]);
for (const titulo of ['EXPERIENCIA', 'WORK EXPERIENCE', 'TRABAJOS', 'EMPLEOS'])
  iguales(`"${titulo}" es de trabajos`, items(titulo, '**Acme** | Dev | *2024*'), [['job', 'Dev', 'Acme', '2024']]);
iguales('una sección con otro nombre no es de trabajos', items('PASANTÍAS', '**Acme** | Dev | *2024*'), [['proj', 'Acme | Dev', '2024']]);

// ---------- Proyectos
iguales('proyecto: nombre, tecnologías, tipo y fecha', items('PROYECTOS', '**Turnos** | *Proyecto académico* | C#, SQL | *2024*'), [
  ['proj', 'Turnos | C#, SQL', 'Proyecto académico | 2024'],
]);
iguales('proyecto: solo el nombre', items('PROYECTOS', '### Turnos'), [['proj', 'Turnos', '']]);

// ---------- Estudios
const estudio = l => items('EDUCACIÓN', l);
iguales('estudio: instituto en negrita, título y fechas', estudio('- **UAI** | Analista | *2020 - 2023*'), [
  ['edu', 'Analista', 'UAI', '2020 - 2023'],
]);
iguales('estudio: en curso', estudio('- **UAI** | Ingeniería | *Marzo 2020 - en curso*'), [
  ['edu', 'Ingeniería', 'UAI', '03/2020 - en curso'],
]);
iguales('estudio: "título en trámite" es parte del título', estudio('- **UAI** | Analista | título en trámite'), [
  ['edu', 'Analista | título en trámite', 'UAI', ''],
]);
iguales('estudio: sin barras es una viñeta', estudio('- Curso suelto'), [['b', 'Curso suelto']]);
iguales('"FORMACIÓN ACADÉMICA" también es de estudios', items('FORMACIÓN ACADÉMICA', '- **UAI** | Analista | *2020*'), [
  ['edu', 'Analista', 'UAI', '2020'],
]);

// ---------- Habilidades y texto
iguales('habilidades: con los dos puntos adentro o afuera', items('HABILIDADES', '- **Lenguajes:** C#, SQL\n- **Bases**: SQL Server'), [
  ['kv', 'Lenguajes', 'C#, SQL'],
  ['kv', 'Bases', 'SQL Server'],
]);
iguales('habilidades: sin categoría es una viñeta', items('HABILIDADES', '- C#, SQL'), [['b', 'C#, SQL']]);
iguales('un párrafo que empieza en negrita sigue siendo párrafo', items('PERFIL', '**Hola**, soy Ana'), [['p', 'Hola, soy Ana']]);
iguales('una lista numerada queda como un párrafo', items('LOGROS', '1. Uno\n2. Dos'), [['p', '1. Uno 2. Dos']]);
iguales('una viñeta partida en dos renglones: el segundo queda como párrafo', items('LOGROS', '- Uno\n  sigue acá'), [
  ['b', 'Uno'],
  ['p', 'sigue acá'],
]);
iguales('una viñeta dentro de otra queda al mismo nivel', items('LOGROS', '- Uno\n  - Dos'), [
  ['b', 'Uno'],
  ['b', 'Dos'],
]);

// ---------- Limpieza del texto
const limpio = t => items('X', `- ${t}`)[0].slice(1).join(': ');
for (const [que, antes, despues] of [
  ['negrita e itálica', 'Con **negrita**, *itálica* y `código`', 'Con negrita, itálica y código'],
  ['un enlace con nombre deja la dirección', '[Mi web](https://www.example.com/ana/)', 'example.com/ana'],
  ['un enlace que ya es una dirección queda igual', '[example.com/ana](https://www.example.com/ana?x=1)', 'example.com/ana'],
  ['los guiones largos pasan a simples', 'uno — dos – tres', 'uno - dos - tres'],
  ['el punto medio pasa a barra', 'uno · dos', 'uno | dos'],
  ['los meses en español', 'Septiembre de 2024 y setiembre 2023', '09/2024 y 09/2023'],
  ['los meses en inglés', 'March 2024', '03/2024'],
  ['una palabra que no es un mes queda igual', 'Windows 2019', 'Windows 2019'],
  ['C#, C++ y .NET no se tocan', 'C#, C++, .NET y snake_case', 'C#, C++, .NET y snake_case'],
  ['un asterisco suelto queda', '5 * 3', '5 * 3'],
])
  iguales(`limpieza: ${que}`, limpio(antes), despues);
bug('limpieza: dos asteriscos sueltos se pierden', limpio('Cálculo 2 * 3 * 4'), 'Cálculo 2 3 4');
bug('limpieza: los guiones bajos dobles de un nombre se pierden', limpio('Métodos __init__'), 'Métodos init');

// ---------- Secciones y comentarios
iguales('el título de sección va en mayúsculas y las vacías se sacan', secciones('## Vacía\n\n## Otra\n\n- a'), [['OTRA', [['b', 'a']]]]);
iguales('dos secciones con el mismo título quedan separadas', secciones('## Otra\n\n- a\n\n## Otra\n\n- b'), [
  ['OTRA', [['b', 'a']]],
  ['OTRA', [['b', 'b']]],
]);
const conLista = mdACv(`${CABECERA}## X\n\n- a <!-- nota mía -->\n\n<!-- NO_TENGO\n- Docker\n\nJava: no figura\n-->`);
iguales('NO_TENGO sale aparte, una por renglón', conLista.noTengo, ['Docker', 'Java: no figura']);
iguales('los comentarios no llegan al CV', conLista.cv.sections, [['X', [['b', 'a']]]]);

fin();
