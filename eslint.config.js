// Reglas de ESLint. Los errores que ya estaban quedaron en eslint-suppressions.json: solo frenan los nuevos.
const js = require('@eslint/js');
const globals = require('globals');
const html = require('eslint-plugin-html');

const solo = (nombres, valor = 'readonly') => Object.fromEntries(nombres.map(n => [n, valor]));

// Lo que n8n le da a cada nodo Code
const N8N = ['$', '$input', '$json'];
// Lo que assemble.py pega en los nodos, según el marcador (ver MODULOS en fuente_workflow/assemble.py)
const PEGADOS = [
  'Textos',
  'CATALOGOS',
  'textosDe', // TEXTOS
  'TOKEN_LOCAL',
  'validarToken', // TOKEN
  'sinAcentos',
  'rutaWindows',
  'fechaLocal',
  'selloLocal',
  'textoDePagina',
  'esFecha',
  'esNegrita',
  'esItalica',
  'fechasDe',
  'fechasDeEstudio',
  'ES_CONTACTO',
  'esContacto',
  'ESTADOS_POSTULACION', // COMUNES
  'mdACv', // PARSER
  'comandos',
  'slugArchivo',
  'nombrePropio',
  'nombresArchivos',
  'archivosTexto',
  'aMarkdown',
  'aTexto',
  'aTex', // COMANDOS
  'ATS_LISTA',
  'PORTALES',
  'PERFILES',
  'perfilDe',
  'normalizarPropios',
  'buscarEnLista',
  'ignorado',
  'hostCoincide',
  'partirUrl',
  'dominioBase',
  'esSitioPublico',
  'detectarAts',
  'detectarSiguiendoEnlace', // ATS
  'leerHtml',
  'sinInvisibles',
  'buscarOrdenes',
  'quitarOrdenes', // TEXTO_OFERTA
  'TERMINOS',
  'terminosEn',
  'cobertura',
  'textoDeCv', // COBERTURA
  'detectarIdioma',
  'IDIOMAS',
  'idiomaValido', // IDIOMA
  'validarCv',
  'terminosAjenos', // VALIDADOR
];

// Cada nodo es el cuerpo de una función async, con return y await sueltos: para leerlo se lo envuelve en una (sin sumar renglones)
const INICIO = '(async function () { ';
const nodoDeN8n = {
  meta: { name: 'nodo-de-n8n' },
  preprocess: codigo => [`${INICIO}${codigo}\n});`],
  postprocess: ([mensajes]) => mensajes.map(m => (m.line === 1 ? { ...m, column: Math.max(1, m.column - INICIO.length) } : m)),
};

module.exports = [
  {
    ignores: [
      '**/node_modules/',
      'salidas/',
      '_obsoleto/',
      '_site/',
      'prueba_demo/',
      'pruebas/ats/',
      '**/*.html',
      '!web/index.html',
      'fuente_workflow/textos.js', // plantilla que completa assemble.py, no es JavaScript válido
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },
  {
    files: ['**/*.js', '**/*.html'],
    rules: { eqeqeq: ['error', 'always', { null: 'ignore' }], 'no-var': 'error', 'prefer-const': 'error' },
  },
  {
    files: ['fuente_workflow/*.js'],
    languageOptions: { globals: solo([...N8N, ...PEGADOS]) },
  },
  {
    files: ['fuente_workflow/[0-9]*.js'],
    processor: nodoDeN8n,
  },
  {
    // Se pegan en los nodos: lo que definen se usa allá
    files: ['fuente_workflow/comandos.js', 'fuente_workflow/token.js'],
    languageOptions: { sourceType: 'script' },
    rules: { 'no-unused-vars': ['error', { vars: 'local' }], 'no-redeclare': ['error', { builtinGlobals: false }] },
  },
  {
    files: ['extension/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser, ...globals.webextensions } },
  },
  {
    // Las funciones que se mandan al navegador usan document, window y lo que define web/index.html
    files: ['pruebas/navegadores/*.js'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions, ...solo(['api', 'irA', 'mostrarResultado', 'mostrarError']) },
    },
  },
  {
    files: ['web/index.html'],
    plugins: { html },
    languageOptions: {
      sourceType: 'script',
      globals: {
        ...globals.browser,
        ...solo([
          'Textos',
          'module',
          'esNegrita',
          'esItalica',
          'fechasDe',
          'fechasDeEstudio',
          'esContacto',
          '__TEXTOS_JS__',
          '__COMUNES_JS__',
          '__IDIOMAS__',
        ]),
      },
    },
  },
];
