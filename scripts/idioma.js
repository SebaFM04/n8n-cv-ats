// Idioma del aviso y del CV, y lo que cambia en el pedido a Claude según el idioma del CV.
// Lo usan "Detectar ATS y extraer oferta", "Armar pedido a Claude" y "Validar respuesta de Claude" (se inyecta en /*IDIOMA*/)
// y pruebas\probar_idioma.js. Sin dependencias: tiene que correr dentro del sandbox del nodo Code.

// Palabras muy comunes de cada idioma que casi no existen en el otro
const PALABRAS_IDIOMA = {
  es: [
    'de',
    'la',
    'que',
    'el',
    'en',
    'los',
    'del',
    'las',
    'por',
    'para',
    'con',
    'una',
    'como',
    'más',
    'sus',
    'experiencia',
    'conocimientos',
    'requisitos',
    'buscamos',
    'trabajo',
    'equipo',
    'años',
    'desarrollo',
    'nuestro',
    'también',
    'sobre',
    'será',
  ],
  en: [
    'the',
    'and',
    'to',
    'of',
    'with',
    'for',
    'you',
    'we',
    'our',
    'your',
    'will',
    'are',
    'is',
    'experience',
    'requirements',
    'skills',
    'team',
    'work',
    'years',
    'have',
    'this',
    'that',
    'what',
    'about',
    'who',
    'strong',
    'ability',
  ],
};

// Devuelve { idioma: 'es' | 'en' | '', confianza: 0..1 }. '' si el texto es corto o está mezclado.
function detectarIdioma(texto) {
  const palabras =
    String(texto || '')
      .toLowerCase()
      .normalize('NFC')
      .match(/[a-záéíóúñü]+/g) || [];
  const cuenta = { es: 0, en: 0 };
  const sets = { es: new Set(PALABRAS_IDIOMA.es), en: new Set(PALABRAS_IDIOMA.en) };
  for (const p of palabras) {
    if (sets.es.has(p)) cuenta.es++;
    if (sets.en.has(p)) cuenta.en++;
  }
  const total = cuenta.es + cuenta.en;
  if (total < 8) return { idioma: '', confianza: 0 };
  const idioma = cuenta.es >= cuenta.en ? 'es' : 'en';
  const confianza = Math.max(cuenta.es, cuenta.en) / total;
  return confianza >= 0.7
    ? { idioma, confianza: Math.round(confianza * 100) / 100 }
    : { idioma: '', confianza: Math.round(confianza * 100) / 100 };
}

// Lo que cambia según el idioma del CV. Las reglas van al pedido a Claude; el informe siempre sale en español.
const IDIOMAS = {
  es: {
    nombre: 'Español',
    sufijo: '',
    asunto: 'Currículum Vitae',
    titulos: [
      'PERFIL PROFESIONAL',
      'HABILIDADES TÉCNICAS',
      'EXPERIENCIA LABORAL',
      'PROYECTOS',
      'EDUCACIÓN',
      'CURSOS Y CERTIFICACIONES',
      'IDIOMAS',
    ],
    regla:
      'El CV va en español rioplatense neutro y profesional, en el mismo tono que el CV fuente. Si el CV fuente está en otro idioma, traducilo fielmente sin agregar ni sacar hechos.',
    fechas: 'Fechas en formato MM/AAAA o AAAA (por ejemplo "08/2026 - 10/2026"). Para un trabajo actual usá "Actualidad".',
  },
  en: {
    nombre: 'Inglés',
    sufijo: '_EN',
    asunto: 'Resume',
    titulos: [
      'PROFESSIONAL SUMMARY',
      'TECHNICAL SKILLS',
      'WORK EXPERIENCE',
      'PROJECTS',
      'EDUCATION',
      'COURSES AND CERTIFICATIONS',
      'LANGUAGES',
    ],
    regla:
      'El CV (cv) va completo en inglés profesional (US English), aunque el CV fuente esté en español: es una traducción fiel, sin agregar ni sacar hechos. ' +
      'Traducí los puestos a su equivalente habitual en inglés (por ejemplo "Desarrollador" es "Developer" y "Analista" es "Analyst"). ' +
      'Los nombres de empresas, instituciones, proyectos, productos y tecnologías quedan como están. ' +
      'Si un título de estudio argentino no tiene un equivalente exacto, traducilo y dejá el nombre original entre paréntesis, por ejemplo "Information Systems Analyst (Analista en Sistemas Informáticos)". ' +
      'Los niveles de idioma se escriben en inglés (por ejemplo "Spanish: Native", "English: B2").',
    fechas: 'Fechas en formato MM/YYYY o YYYY (por ejemplo "08/2026 - 10/2026"). Para un trabajo actual usá "Present".',
  },
};
const idiomaValido = i => (IDIOMAS[i] ? i : 'es');

// assemble.py busca esta línea entera para sacarla al pegar el archivo en los nodos
// prettier-ignore
if (typeof module !== 'undefined') module.exports = { detectarIdioma, IDIOMAS, idiomaValido };
