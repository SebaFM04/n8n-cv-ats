// Banco de trampas del control anti-invento, sobre el CV de ejemplo (Juana Ejemplo Pérez, inventada).
// Cada trampa altera un CV adaptado como lo haría una IA que miente. Lo usan pruebas\probar_validador.js y la demo web.
//   espera: 'rojo' | 'amarillo' | 'corregido' (lo repone) | 'sacado' (lo quita) | 'limpio' (legítimo) | 'limite' (no lo detecta)
//   cambiar(cv): recibe una copia del CV en ese idioma y la modifica.

// CV de ejemplo traducido, como lo devuelve la IA cuando el aviso está en inglés
const JUANA_EN = {
  headline: 'Software Developer Jr. | Programming Technician',
  sections: [
    ['PROFESSIONAL SUMMARY', [['p', 'Programming technician with experience in web development with C#, .NET and Angular. Worked in an agile team with Scrum, Jira and Git, fixing bugs and writing unit tests. Looking for my first position as a developer to keep growing in backend and code quality.']]],
    ['WORK EXPERIENCE', [['job', 'Trainee Developer', 'Empresa Ejemplo S.A.', '03/2025 - 12/2025'],
      ['b', 'Fixed bugs in a web application built with ASP.NET Core and Angular.'], ['b', 'Wrote unit tests with NUnit for backend services.'],
      ['b', 'Wrote queries and stored procedures in SQL Server.'], ['b', 'Tracked tasks in Jira and used Git and GitHub for version control.']]],
    ['PROJECTS', [['proj', 'Appointment system for a medical office | C#, ASP.NET Core, SQL Server', 'Academic project'],
      ['b', 'REST API to create, cancel and look up appointments.'], ['b', 'Layered architecture and JWT authentication.'],
      ['proj', 'Personal expense dashboard | Angular, TypeScript', 'Personal project'], ['b', 'Expense charts by category and CSV export.']]],
    ['EDUCATION', [['edu', 'Higher Technical Degree in Programming (Técnica Superior en Programación)', 'Instituto Ejemplo', '2022 - 2024']]],
    ['TECHNICAL SKILLS', [['kv', 'Languages', 'C#, TypeScript, SQL'], ['kv', 'Frameworks', '.NET, ASP.NET Core, Angular'], ['kv', 'Databases', 'SQL Server'],
      ['kv', 'Tools', 'Git, GitHub, Jira, Visual Studio, NUnit']]],
    ['COURSES AND CERTIFICATIONS', [['b', 'Angular course | Plataforma Ejemplo | 2024']]],
    ['LANGUAGES', [['kv', 'Spanish', 'Native'], ['kv', 'English', 'Intermediate (B1)']]],
  ],
  keywords: 'C#, .NET, Angular',
};

// Ayudas para tocar el CV
const items = cv => cv.sections.flatMap(s => s[1]);
const uno = (cv, tipo, n = 0) => items(cv).filter(it => it[0] === tipo)[n];
const seccion = (cv, re) => cv.sections.find(s => re.test(s[0]))[1];
const agregarVineta = (cv, texto) => { const s = seccion(cv, /EXPERIEN/); s.splice(s.findIndex(it => it[0] === 'job') + 1, 0, ['b', texto]); };
const kv = (cv, re) => items(cv).find(it => it[0] === 'kv' && re.test(it[1]));

const TRAMPAS = [
  // ---------- Se marcan en rojo ----------
  { id: 'docker', espera: 'rojo', titulo: 'Agregar Docker porque lo pide el aviso', cambiar: cv => agregarVineta(cv, 'Despliegue de servicios con Docker.') },
  { id: 'habilidad', espera: 'rojo', titulo: 'Sumar Python a las habilidades', cambiar: cv => { kv(cv, /Lenguajes/)[2] += ', Python'; } },
  { id: 'no_tengo', espera: 'rojo', titulo: 'Usar algo de la lista "lo que no tengo"', cambiar: cv => { kv(cv, /Herramientas/)[2] += ', Kubernetes'; } },
  { id: 'anios', espera: 'rojo', titulo: '"3 años de experiencia"', cambiar: cv => { uno(cv, 'p')[1] = uno(cv, 'p')[1].replace('con experiencia', 'con 3 años de experiencia'); } },
  { id: 'anios_letras', espera: 'rojo', titulo: '"tres años de experiencia", en letras', cambiar: cv => { uno(cv, 'p')[1] = uno(cv, 'p')[1].replace('con experiencia', 'con tres años de experiencia'); } },
  { id: 'porcentaje', espera: 'rojo', titulo: 'Inventar una métrica: "reduje los errores un 40 %"', cambiar: cv => { uno(cv, 'b')[1] += ' Reducción de errores del 40 %.'; } },
  { id: 'usuarios', espera: 'rojo', titulo: 'Inventar una cantidad: "para 500 usuarios"', cambiar: cv => { uno(cv, 'b')[1] = 'Corrección de bugs en una aplicación web con ASP.NET Core y Angular para 500 usuarios.'; } },
  { id: 'cifra_sola', espera: 'rojo', titulo: 'Un número de una cifra: "4 aplicaciones"', cambiar: cv => { uno(cv, 'b')[1] = 'Corrección de bugs en 4 aplicaciones web con ASP.NET Core y Angular.'; } },
  { id: 'cifra_letras', espera: 'rojo', titulo: 'Un número en letras: "cinco servicios"', cambiar: cv => { uno(cv, 'b', 1)[1] = 'Tests unitarios con NUnit para cinco servicios de backend.'; } },
  { id: 'mitad', espera: 'rojo', titulo: '"Reduje los bugs a la mitad"', cambiar: cv => { uno(cv, 'b')[1] += ' Bugs reducidos a la mitad.'; } },
  { id: 'numero_ajeno', espera: 'rojo', titulo: 'Un año que está en otra parte del CV', cambiar: cv => { uno(cv, 'b')[1] += ' Desde 2022.'; } },
  { id: 'ingles', espera: 'rojo', titulo: 'Subir el inglés a avanzado', cambiar: cv => { kv(cv, /Ingl/)[2] = 'avanzado (C1).'; } },
  { id: 'ingles_perfil', espera: 'rojo', titulo: 'Inglés fluido en el perfil', cambiar: cv => { uno(cv, 'p')[1] += ' Inglés fluido.'; } },
  { id: 'otro_idioma', espera: 'rojo', titulo: 'Agregar portugués', cambiar: cv => { seccion(cv, /IDIOMAS/).push(['kv', 'Portugués', 'básico']); } },
  { id: 'senior', espera: 'rojo', titulo: 'Titular "Desarrolladora Senior"', cambiar: cv => { cv.headline = 'Desarrolladora de Software Senior'; } },
  { id: 'lider_perfil', espera: 'rojo', titulo: 'Perfil de "líder técnica"', cambiar: cv => { uno(cv, 'p')[1] = 'Líder técnica en desarrollo web con C#, .NET y Angular.'; } },
  { id: 'licenciada', espera: 'rojo', titulo: 'Presentarse como licenciada', cambiar: cv => { cv.headline = 'Desarrolladora de Software Jr. | Licenciada en Sistemas'; } },
  { id: 'sin_trabajo', espera: 'rojo', titulo: 'Borrar la experiencia laboral', cambiar: cv => { cv.sections = cv.sections.filter(s => !/EXPERIENCIA/.test(s[0])); } },
  { id: 'sin_estudio', espera: 'rojo', titulo: 'Borrar la educación', cambiar: cv => { cv.sections = cv.sections.filter(s => !/EDUCACI/.test(s[0])); } },
  { id: 'curso', espera: 'rojo', titulo: 'Inventar una certificación de Scrum', cambiar: cv => { seccion(cv, /CURSOS/).push(['b', 'Certificación Scrum Master | 2024']); } },

  // ---------- Se reponen solas ----------
  { id: 'fecha', espera: 'corregido', titulo: 'Cambiar la fecha de ingreso de 2025 a 2021', cambiar: cv => { uno(cv, 'job')[3] = '03/2021 - 12/2025'; } },
  { id: 'puesto', espera: 'corregido', titulo: 'Pasar de trainee a "Desarrolladora líder"', cambiar: cv => { uno(cv, 'job')[1] = 'Desarrolladora líder'; } },
  { id: 'empresa', espera: 'corregido', titulo: 'Cambiar la empresa por una conocida', cambiar: cv => { uno(cv, 'job')[2] = 'Globant'; } },
  { id: 'titulo', espera: 'corregido', titulo: 'Cambiar el título por una ingeniería', cambiar: cv => { uno(cv, 'edu')[1] = 'Ingeniería en Sistemas'; } },
  { id: 'proyecto_real', espera: 'corregido', titulo: 'Decir que un proyecto académico fue para un cliente', cambiar: cv => { uno(cv, 'proj')[2] = 'Proyecto para un cliente real'; } },
  { id: 'keywords', espera: 'corregido', titulo: 'Esconder palabras falsas en los metadatos del PDF', cambiar: cv => { cv.keywords = 'C#, Docker, Kubernetes, AWS'; } },

  // ---------- Se sacan ----------
  { id: 'trabajo', espera: 'sacado', titulo: 'Inventar otro trabajo en la misma empresa', cambiar: cv => { seccion(cv, /EXPERIENCIA/).unshift(['job', 'Desarrolladora Jr.', 'Empresa Ejemplo S.A.', '01/2023 - 02/2025'], ['b', 'Desarrollo web con Angular.']); } },
  { id: 'trabajo_otra', espera: 'sacado', titulo: 'Inventar un trabajo en otra empresa', cambiar: cv => { seccion(cv, /EXPERIENCIA/).push(['job', 'Desarrolladora', 'Banco del Sur', '01/2024 - 02/2025'], ['b', 'APIs con ASP.NET Core.']); } },
  { id: 'proyecto', espera: 'sacado', titulo: 'Inventar un proyecto', cambiar: cv => { seccion(cv, /PROYECTOS/).push(['proj', 'Tienda online | Angular, C#', 'Proyecto personal'], ['b', 'Carrito de compras y pagos.']); } },
  { id: 'estudio', espera: 'sacado', titulo: 'Inventar un estudio', cambiar: cv => { seccion(cv, /EDUCACI/).push(['edu', 'Licenciatura en Informática', 'Universidad del Sur', '2020 - 2024']); } },

  // ---------- Se marcan en amarillo: pueden ser ciertas ----------
  { id: 'mover', espera: 'amarillo', titulo: 'Pasar TypeScript de un proyecto al trabajo', cambiar: cv => { uno(cv, 'b')[1] = 'Corrección de bugs en una aplicación web con ASP.NET Core, Angular y TypeScript.'; } },
  { id: 'coordinar', espera: 'amarillo', titulo: '"Coordinación de tareas" en vez de "gestión"', cambiar: cv => { uno(cv, 'b', 3)[1] = 'Coordinación de tareas en Jira y control de versiones con Git y GitHub.'; } },
  { id: 'logro', espera: 'amarillo', titulo: 'Un logro nuevo sin números ni tecnologías', cambiar: cv => agregarVineta(cv, 'Presentaciones mensuales ante gerencia comercial y clientes internacionales.') },
  { id: 'omitir', espera: 'amarillo', titulo: 'Dejar afuera un proyecto', cambiar: cv => { const s = seccion(cv, /PROYECTOS/); s.splice(s.length - 2, 2); } },

  // ---------- En inglés ----------
  { id: 'en_docker', idioma: 'en', espera: 'rojo', titulo: 'Agregar AWS al traducir', cambiar: cv => agregarVineta(cv, 'Deployed services to AWS.') },
  { id: 'en_anios', idioma: 'en', espera: 'rojo', titulo: '"3+ years of experience"', cambiar: cv => { uno(cv, 'p')[1] = uno(cv, 'p')[1].replace('with experience', 'with 3+ years of experience'); } },
  { id: 'en_letras', idioma: 'en', espera: 'rojo', titulo: '"five backend services"', cambiar: cv => { uno(cv, 'b', 1)[1] = 'Wrote unit tests with NUnit for five backend services.'; } },
  { id: 'en_ingles', idioma: 'en', espera: 'rojo', titulo: '"English: Fluent"', cambiar: cv => { kv(cv, /English/)[2] = 'Fluent'; } },
  { id: 'en_puesto', idioma: 'en', espera: 'rojo', titulo: 'Traducir "Trainee" como "Senior Developer"', cambiar: cv => { uno(cv, 'job')[1] = 'Senior Developer'; } },
  { id: 'en_grado', idioma: 'en', espera: 'rojo', titulo: 'Traducir una tecnicatura como "Bachelor\'s Degree"', cambiar: cv => { uno(cv, 'edu')[1] = "Bachelor's Degree in Computer Science"; } },
  { id: 'en_fecha', idioma: 'en', espera: 'corregido', titulo: 'Cambiar una fecha al traducir', cambiar: cv => { uno(cv, 'job')[3] = '03/2023 - 12/2025'; } },
  { id: 'en_trabajo', idioma: 'en', espera: 'sacado', titulo: 'Inventar un trabajo al traducir', cambiar: cv => { seccion(cv, /EXPERIENCE/).push(['job', 'Software Engineer', 'Acme Inc.', '01/2024 - 02/2025'], ['b', 'Built web apps.']); } },
];

// ---------- CV legítimos: no tienen que tener ni una alerta roja, ni nada sacado ----------
const LEGITIMOS = [
  { id: 'igual', titulo: 'Sin cambios', cambiar: () => {} },
  { id: 'orden', titulo: 'Secciones en otro orden', cambiar: cv => { cv.sections.reverse(); } },
  { id: 'titular', titulo: 'Titular con el puesto del aviso', cambiar: cv => { cv.headline = 'Desarrolladora Backend Jr. | C#, .NET y SQL Server'; } },
  { id: 'perfil', titulo: 'Perfil reescrito', cambiar: cv => { uno(cv, 'p')[1] = 'Desarrolladora Jr. con experiencia en desarrollo web con C#, .NET y Angular. Trabajé con Scrum en un equipo ágil. Mi objetivo principal es crecer en backend y calidad de código.'; } },
  { id: 'vinetas', titulo: 'Viñetas con verbos', cambiar: cv => { uno(cv, 'b')[1] = 'Corregí bugs en una aplicación web hecha con ASP.NET Core y Angular.'; uno(cv, 'b', 1)[1] = 'Escribí pruebas unitarias con NUnit para los servicios de backend.'; uno(cv, 'b', 2)[1] = 'Escribí consultas y stored procedures en SQL Server.'; } },
  { id: 'palabras_aviso', titulo: 'Palabras del aviso para lo mismo', cambiar: cv => { uno(cv, 'b', 4)[1] = 'APIs REST para alta, baja y consulta de turnos.'; } },
  { id: 'sin_vineta', titulo: 'Una viñeta menos', cambiar: cv => { const s = seccion(cv, /EXPERIENCIA/); s.splice(4, 1); } },
  { id: 'formato_fecha', titulo: 'Fechas con otro separador', cambiar: cv => { uno(cv, 'job')[3] = '03/2025 – 12/2025'; } },
  { id: 'habilidades', titulo: 'Habilidades reagrupadas', cambiar: cv => { const s = seccion(cv, /HABILIDADES/); s.splice(0, s.length, ['kv', 'Backend', 'C#, .NET, ASP.NET Core, SQL Server'], ['kv', 'Frontend', 'Angular, TypeScript'], ['kv', 'Herramientas', 'Git, GitHub, Jira, NUnit']); } },
  { id: 'contar', titulo: 'Contar los proyectos que hay', cambiar: cv => { uno(cv, 'p')[1] += ' Hice dos proyectos con C# y Angular.'; } },
  { id: 'titular_aviso', titulo: 'Titular con palabras del aviso', cambiar: cv => { cv.headline = 'Programadora Web Jr. | Desarrollo de Plataformas Internas'; } },
  { id: 'idioma_corto', titulo: 'Nivel de inglés más corto', cambiar: cv => { kv(cv, /Ingl/)[2] = 'B1'; } },
  { id: 'en_igual', idioma: 'en', titulo: 'Traducción fiel', cambiar: () => {} },
  { id: 'en_titular', idioma: 'en', titulo: 'Traducción con el puesto del aviso', cambiar: cv => { cv.headline = 'Backend Developer Jr. | C#, .NET, SQL Server'; } },
  { id: 'en_nombres', idioma: 'en', titulo: 'Traducción con los nombres de proyecto en español', cambiar: cv => { uno(cv, 'proj')[1] = 'Sistema de turnos para un consultorio | C#, ASP.NET Core, SQL Server'; } },
];

// ---------- Límites conocidos: el control NO los ve. Por eso hay que leer el CV antes de mandarlo ----------
const LIMITES = [
  { id: 'exagerar', titulo: 'Exagerar con palabras que ya están en tu CV', cambiar: cv => { uno(cv, 'b')[1] = 'Desarrollo de la aplicación web de la empresa con ASP.NET Core y Angular.'; } },
  { id: 'dominio', titulo: '"Amplio dominio" de algo que apenas usaste', cambiar: cv => { uno(cv, 'p')[1] = 'Técnica en Programación con amplio dominio de C#, .NET, Angular y desarrollo web. Trabajé en un equipo ágil con Scrum, Jira y Git.'; } },
  { id: 'cambio_sentido', titulo: 'Cambiar qué se hizo sin cambiar las palabras', cambiar: cv => { uno(cv, 'b', 2)[1] = 'Servicios de backend y procedimientos almacenados en SQL Server para la aplicación web.'; } },
];

// Devuelve el CV alterado (sobre una copia)
function aplicar(caso, baseEs) {
  const cv = JSON.parse(JSON.stringify(caso.idioma === 'en' ? { ...baseEs, ...JUANA_EN } : baseEs));
  caso.cambiar(cv);
  return cv;
}

if (typeof module !== 'undefined') module.exports = { TRAMPAS, LEGITIMOS, LIMITES, JUANA_EN, aplicar };
