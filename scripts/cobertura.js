// Palabras clave de un aviso y cuántas cubre un CV, sin IA: un diccionario de términos con sus sinónimos y siglas.
// Lo usan los nodos "Detectar ATS y extraer oferta" y "Validar respuesta" (se inyecta en /*COBERTURA*/)
// y pruebas\probar_cobertura.js. Sin dependencias: tiene que correr dentro del sandbox del nodo Code.
const { sinAcentos } = require('./comunes.js');

// [nombre visible, categoría, ...formas]. Las formas se comparan sin mayúsculas ni tildes y como palabra completa.
// Una forma que empieza con "=" se compara respetando mayúsculas: "Go", "REST" o "React" en minúscula son palabras comunes en inglés.
// Solo sinónimos de verdad: "Scrum" no cuenta como "metodologías ágiles" ni "NUnit" como "pruebas unitarias".
const TERMINOS = [
  ['C#', 'Lenguajes', 'c#', 'csharp', 'c sharp'],
  ['Java', 'Lenguajes', 'java'],
  ['JavaScript', 'Lenguajes', 'javascript', 'js', 'ecmascript', 'es6'],
  ['TypeScript', 'Lenguajes', 'typescript'],
  ['Python', 'Lenguajes', 'python'],
  ['PHP', 'Lenguajes', 'php'],
  ['Go', 'Lenguajes', 'golang', '=Go'],
  ['Kotlin', 'Lenguajes', 'kotlin'],
  ['Swift', 'Lenguajes', '=Swift'],
  ['Ruby', 'Lenguajes', 'ruby'],
  ['Rust', 'Lenguajes', 'rust'],
  ['C++', 'Lenguajes', 'c++', 'cpp'],
  ['Visual Basic', 'Lenguajes', 'visual basic', 'vb.net', 'vba'],
  ['JSON', 'Datos', 'json'],
  ['XML', 'Datos', 'xml'],
  ['SQL', 'Bases de datos', 'sql', 't-sql', 'tsql', 'pl/sql', 'plsql'],
  ['HTML', 'Frontend', 'html', 'html5'],
  ['CSS', 'Frontend', 'css', 'css3'],
  ['Sass', 'Frontend', 'sass', 'scss'],
  ['.NET', 'Frameworks', '.net', 'dotnet', 'asp.net', '.net core', '.net framework', 'net core'],
  ['ASP.NET', 'Frameworks', 'asp.net', 'asp.net core', 'asp.net mvc', 'web forms', 'webforms'],
  ['Entity Framework', 'Frameworks', 'entity framework', 'ef core'],
  ['LINQ', 'Frameworks', 'linq'],
  ['Blazor', 'Frameworks', 'blazor'],
  ['Angular', 'Frameworks', 'angular'],
  ['AngularJS', 'Frameworks', 'angularjs', 'angular.js'],
  ['React', 'Frameworks', 'react.js', 'reactjs', '=React'],
  ['React Native', 'Frameworks', 'react native'],
  ['Vue', 'Frameworks', 'vue', 'vue.js', 'vuejs'],
  ['Next.js', 'Frameworks', 'next.js', 'nextjs'],
  ['Node.js', 'Frameworks', 'node.js', 'nodejs', '=Node'],
  ['Express', 'Frameworks', 'express.js', 'expressjs', '=Express'],
  ['NestJS', 'Frameworks', 'nestjs', 'nest.js'],
  ['Spring', 'Frameworks', 'spring boot', 'springboot', '=Spring'],
  ['Django', 'Frameworks', 'django'],
  ['Flask', 'Frameworks', 'flask'],
  ['FastAPI', 'Frameworks', 'fastapi'],
  ['Laravel', 'Frameworks', 'laravel'],
  ['Flutter', 'Frameworks', 'flutter'],
  ['jQuery', 'Frameworks', 'jquery'],
  ['Bootstrap', 'Frontend', 'bootstrap'],
  ['Tailwind', 'Frontend', 'tailwind', 'tailwindcss'],
  ['Redux', 'Frontend', 'redux'],
  ['RxJS', 'Frontend', 'rxjs'],
  ['SQL Server', 'Bases de datos', 'sql server', 'mssql', 'ms sql', 'microsoft sql server'],
  ['MySQL', 'Bases de datos', 'mysql'],
  ['PostgreSQL', 'Bases de datos', 'postgresql', 'postgres'],
  ['Oracle', 'Bases de datos', 'oracle', 'oracle db', 'oracle database'],
  ['MongoDB', 'Bases de datos', 'mongodb', 'mongo'],
  ['Redis', 'Bases de datos', 'redis'],
  ['SQLite', 'Bases de datos', 'sqlite'],
  [
    'Bases de datos relacionales',
    'Bases de datos',
    'bases de datos relacionales',
    'base de datos relacional',
    'relational databases',
    'relational database',
  ],
  ['NoSQL', 'Bases de datos', 'nosql'],
  [
    'Stored procedures',
    'Bases de datos',
    'stored procedures',
    'stored procedure',
    'procedimientos almacenados',
    'procedimiento almacenado',
  ],
  ['ORM', 'Bases de datos', 'orm'],
  ['API REST', 'Arquitectura', '=REST', 'restful', 'api rest', 'apis rest', 'rest api', 'rest apis', 'servicios rest'],
  ['APIs', 'Arquitectura', 'api', 'apis'],
  ['GraphQL', 'Arquitectura', 'graphql'],
  ['SOAP', 'Arquitectura', 'soap'],
  ['Microservicios', 'Arquitectura', 'microservicios', 'microservices', 'microservice', 'microservicio'],
  ['MVC', 'Arquitectura', 'mvc', 'modelo vista controlador', 'model view controller'],
  ['Arquitectura en capas', 'Arquitectura', 'arquitectura en capas', 'n capas', 'n-capas', 'layered architecture', 'multicapa'],
  ['Clean Architecture', 'Arquitectura', 'clean architecture', 'arquitectura limpia'],
  ['Patrones de diseño', 'Arquitectura', 'patrones de diseno', 'design patterns', 'patron de diseno'],
  ['SOLID', 'Arquitectura', '=SOLID', 'principios solid'],
  [
    'POO',
    'Arquitectura',
    'poo',
    'oop',
    'programacion orientada a objetos',
    'object oriented programming',
    'object-oriented programming',
    'orientacion a objetos',
    'orientada a objetos',
    'object oriented',
  ],
  ['UML', 'Arquitectura', 'uml'],
  [
    'Pruebas unitarias',
    'Testing',
    'pruebas unitarias',
    'prueba unitaria',
    'unit test',
    'unit tests',
    'unit testing',
    'tests unitarios',
    'test unitarios',
    'testing unitario',
  ],
  [
    'Pruebas automatizadas',
    'Testing',
    'pruebas automatizadas',
    'automatizacion de pruebas',
    'test automation',
    'automated testing',
    'testing automatizado',
    'tests automatizados',
  ],
  ['Pruebas de integración', 'Testing', 'pruebas de integracion', 'integration testing', 'integration tests', 'tests de integracion'],
  ['TDD', 'Testing', 'tdd', 'test driven development', 'desarrollo guiado por pruebas'],
  ['BDD', 'Testing', 'bdd', 'behavior driven development'],
  ['QA', 'Testing', 'qa', 'quality assurance', 'aseguramiento de la calidad', 'control de calidad'],
  ['NUnit', 'Testing', 'nunit'],
  ['xUnit', 'Testing', 'xunit'],
  ['MSTest', 'Testing', 'mstest'],
  ['JUnit', 'Testing', 'junit'],
  ['Jest', 'Testing', 'jest'],
  ['Jasmine', 'Testing', 'jasmine'],
  ['Karma', 'Testing', 'karma'],
  ['Selenium', 'Testing', 'selenium', 'selenium webdriver', 'webdriver'],
  ['Cypress', 'Testing', 'cypress'],
  ['Playwright', 'Testing', 'playwright'],
  ['Appium', 'Testing', 'appium'],
  ['Postman', 'Herramientas', 'postman'],
  ['Swagger', 'Herramientas', 'swagger', 'openapi'],
  ['Git', 'Herramientas', 'git'],
  ['GitHub', 'Herramientas', 'github'],
  ['GitLab', 'Herramientas', 'gitlab'],
  ['Bitbucket', 'Herramientas', 'bitbucket'],
  ['Azure DevOps', 'Herramientas', 'azure devops', 'tfs', 'team foundation server'],
  ['Jira', 'Herramientas', 'jira'],
  ['Confluence', 'Herramientas', 'confluence'],
  ['Visual Studio', 'Herramientas', 'visual studio'],
  ['VS Code', 'Herramientas', 'vs code', 'vscode', 'visual studio code'],
  [
    'CI/CD',
    'DevOps',
    'ci/cd',
    'ci cd',
    'integracion continua',
    'continuous integration',
    'entrega continua',
    'continuous delivery',
    'despliegue continuo',
    'continuous deployment',
  ],
  ['GitHub Actions', 'DevOps', 'github actions'],
  ['Jenkins', 'DevOps', 'jenkins'],
  ['Docker', 'DevOps', 'docker'],
  ['Kubernetes', 'DevOps', 'kubernetes', 'k8s'],
  ['Terraform', 'DevOps', 'terraform'],
  ['Linux', 'DevOps', 'linux', 'ubuntu'],
  ['IIS', 'DevOps', 'iis'],
  ['Azure', 'Nube', 'azure', 'microsoft azure'],
  ['AWS', 'Nube', 'aws', 'amazon web services'],
  ['GCP', 'Nube', 'gcp', 'google cloud', 'google cloud platform'],
  ['Cloud', 'Nube', 'cloud', 'nube', 'cloud computing'],
  ['Kafka', 'Arquitectura', 'kafka'],
  ['RabbitMQ', 'Arquitectura', 'rabbitmq'],
  ['Power BI', 'Datos', 'power bi', 'powerbi'],
  ['Excel', 'Datos', '=Excel'],
  ['ETL', 'Datos', 'etl'],
  ['Machine Learning', 'Datos', 'machine learning', 'aprendizaje automatico'],
  ['IA generativa', 'Datos', 'ia generativa', 'generative ai', 'genai', 'llm', 'llms'],
  ['Inteligencia artificial', 'Datos', '=IA', '=AI', 'inteligencia artificial', 'artificial intelligence'],
  ['Claude Code', 'Herramientas', 'claude code'],
  ['GitHub Copilot', 'Herramientas', 'github copilot', 'copilot'],
  ['ERP', 'Herramientas', '=ERP', 'erps'],
  ['Odoo', 'Herramientas', 'odoo'],
  [
    'Integraciones',
    'Arquitectura',
    'integraciones',
    'integracion de sistemas',
    'integracion con servicios externos',
    'integrar sistemas',
    'system integration',
    'systems integration',
    'integration with external services',
  ],
  ['Automatización de procesos', 'Metodologías', 'automatizacion de procesos', 'automatizar procesos', 'process automation', '=RPA'],
  ['SAP', 'Herramientas', 'sap', 'abap'],
  ['Salesforce', 'Herramientas', 'salesforce'],
  ['Scrum', 'Metodologías', 'scrum'],
  ['Kanban', 'Metodologías', 'kanban'],
  [
    'Metodologías ágiles',
    'Metodologías',
    'metodologias agiles',
    'metodologia agil',
    'agile',
    'equipo agil',
    'equipos agiles',
    'entorno agil',
    'entornos agiles',
    'marco agil',
    'marcos agiles',
    'desarrollo agil',
    'enfoque agil',
  ],
  ['Code review', 'Metodologías', 'code review', 'code reviews', 'revision de codigo', 'revisiones de codigo'],
  ['Documentación técnica', 'Metodologías', 'documentacion tecnica', 'technical documentation'],
  [
    'Análisis funcional',
    'Metodologías',
    'analisis funcional',
    'relevamiento de requerimientos',
    'levantamiento de requerimientos',
    'requirements gathering',
    'analisis de requerimientos',
  ],
  ['Inglés', 'Idiomas', 'ingles', 'english'],
  ['Portugués', 'Idiomas', 'portugues', 'portuguese'],
];

// Texto normalizado (minúsculas, sin tildes) con el índice de cada carácter en el original, para recuperar la forma escrita
function normalizarCob(texto) {
  const orig = String(texto || '');
  let norm = '';
  const mapa = [];
  for (let i = 0; i < orig.length; i++) {
    const n = sinAcentos(orig[i]).toLowerCase();
    for (let k = 0; k < n.length; k++) {
      norm += n[k];
      mapa.push(i);
    }
  }
  return { orig, norm, mapa };
}
const escReCob = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ALNUM_COB = 'a-z0-9+#';
// Busca una forma como palabra completa; devuelve cómo está escrita en el texto, o ''
function buscarFormaCob(t, forma) {
  if (forma.startsWith('=')) {
    const f = forma.slice(1);
    const m = t.orig.match(new RegExp(`(^|[^A-Za-z0-9+#])${escReCob(f)}(?![A-Za-z0-9+#])`));
    return m ? f : '';
  }
  const f = normalizarCob(forma).norm;
  const re = new RegExp(`(^|[^${ALNUM_COB}])${escReCob(f)}(?![${ALNUM_COB}])`);
  const m = t.norm.match(re);
  if (!m) return '';
  // "C#." o ".NET" al final de una frase: el punto no es parte de la palabra
  const ini = m.index + m[1].length;
  return t.orig.slice(t.mapa[ini], t.mapa[ini + f.length - 1] + 1);
}
// Qué términos del diccionario aparecen en un texto: [{ nombre, categoria, forma }]
function terminosEn(texto) {
  const t = normalizarCob(texto);
  const out = [];
  for (const [nombre, categoria, ...formas] of TERMINOS) {
    for (const f of formas) {
      const forma = buscarFormaCob(t, f);
      if (forma) {
        out.push({ nombre, categoria, forma });
        break;
      }
    }
  }
  return out;
}

// Cobertura: de los términos del aviso, cuáles tiene el CV fuente y cuáles quedaron en el CV adaptado (si se pasa)
// Devuelve { terminos: [{ nombre, categoria, enAviso, enFuente, enAdaptado }], total, tenes, quedaron, faltan, perdidos, porcentaje }
function cobertura({ aviso, fuente, adaptado }) {
  const enFuente = new Map(terminosEn(fuente).map(x => [x.nombre, x.forma]));
  const enAdaptado = adaptado == null ? null : new Map(terminosEn(adaptado).map(x => [x.nombre, x.forma]));
  const terminos = terminosEn(aviso).map(x => ({
    nombre: x.nombre,
    categoria: x.categoria,
    enAviso: x.forma,
    enFuente: enFuente.get(x.nombre) || '',
    enAdaptado: enAdaptado ? enAdaptado.get(x.nombre) || '' : null,
  }));
  const tenes = terminos.filter(x => x.enFuente);
  const quedaron = enAdaptado ? tenes.filter(x => x.enAdaptado) : [];
  const base = enAdaptado ? tenes.length : terminos.length;
  const hechos = enAdaptado ? quedaron.length : tenes.length;
  return {
    terminos,
    total: terminos.length,
    tenes: tenes.length,
    quedaron: enAdaptado ? quedaron.length : null,
    faltan: terminos.filter(x => !x.enFuente).map(x => x.nombre),
    perdidos: enAdaptado ? tenes.filter(x => !x.enAdaptado).map(x => x.nombre) : [],
    porcentaje: base ? Math.round((100 * hechos) / base) : null,
  };
}

// Texto visible de un cv.json (lo que lee el ATS): titular y secciones. Las "keywords" van a los metadatos y no cuentan.
function textoDeCv(cv) {
  const partes = [cv.headline || ''];
  for (const [titulo, items] of cv.sections || []) {
    partes.push(titulo);
    for (const it of items || []) partes.push(...it.slice(1));
  }
  return partes.join('\n');
}

// assemble.py busca esta línea entera para sacarla al pegar el archivo en los nodos
// prettier-ignore
if (typeof module !== 'undefined') module.exports = { cobertura, terminosEn, textoDeCv, TERMINOS };
