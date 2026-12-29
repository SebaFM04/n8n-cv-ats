// Reglas de ESLint. Los errores que ya estaban quedaron en eslint-suppressions.json: solo frenan los nuevos.
const js = require('@eslint/js');
const globals = require('globals');
const { leerPedazo, PEDAZO } = require('./scripts/pagina.js');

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

// La página entera, con los pedazos de la carpeta web en su lugar: sus scripts comparten los nombres, así que se miran todos juntos.
// Lo que no es JavaScript queda en blanco. Cada mensaje dice en qué archivo y renglón está de verdad
let origen = [];
const pagina = {
  meta: { name: 'pagina' },
  preprocess: html => {
    let enScript = false;
    const renglones = [];
    origen = [];
    const sumar = (texto, archivo, n) => {
      const abre = texto.match(/^<script[^>]*>/);
      if (abre) enScript = true;
      const cierra = enScript && texto.includes('</script>');
      renglones.push(enScript ? texto.replace(/^<script[^>]*>/, x => ' '.repeat(x.length)).replace('</script>', '') : '');
      origen.push([archivo, n]);
      if (cierra) enScript = false;
    };
    html.split(/\r?\n/).forEach((r, i) => {
      const [, pedazo] = r.match(new RegExp(`^${PEDAZO.source}$`)) || [];
      if (!pedazo) return sumar(r, 'index.html', i + 1);
      leerPedazo(pedazo)
        .split(/\r?\n/)
        .forEach((x, k) => sumar(x, pedazo, k + 1));
    });
    return [renglones.join('\n')];
  },
  postprocess: ([mensajes]) =>
    mensajes.map(m => {
      const [archivo, line] = origen[m.line - 1] || ['index.html', 1];
      return {
        ...m,
        line,
        endLine: undefined,
        endColumn: undefined,
        fix: undefined,
        suggestions: undefined,
        message: `web/${archivo}:${line} ${m.message}`,
      };
    }),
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
      'web/*.js', // se miran con web/index.html, que es donde se juntan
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
    processor: pagina,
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
