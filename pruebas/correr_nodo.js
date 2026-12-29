// Corre en memoria el código de un nodo Code del workflow, sin n8n: arma $, $input y this.helpers con lo que se le pase.
// Uso: correrNodo('01_entradas.js', { json, binarios: { cv: { fileName, texto } }, nodos: { 'Obtener entradas': {...} } })
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const os = require('os');

const RAIZ = path.join(__dirname, '..');
let workflow = null;

// Usa el workflow armado por assemble.py: así se prueba lo mismo que corre n8n
function armado() {
  if (workflow) return workflow;
  const archivoPy = path.join(RAIZ, 'python_path.txt');
  const py = fs.existsSync(archivoPy)
    ? fs.readFileSync(archivoPy, 'utf8').trim().replace(/^"|"$/g, '')
    : process.platform === 'win32'
      ? 'python'
      : 'python3';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nodos-'));
  const salida = path.join(dir, 'wf.json');
  try {
    execFileSync(py, [path.join(RAIZ, 'fuente_workflow', 'assemble.py'), salida], { stdio: 'pipe' });
    workflow = JSON.parse(fs.readFileSync(salida, 'utf8'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return workflow;
}

// Clave local que crea assemble.py: los pedidos simulados la llevan, salvo que la prueba mande otra
const conToken = json =>
  json.query ? json : { ...json, query: { t: fs.readFileSync(path.join(RAIZ, 'token_local.txt'), 'utf8').trim() } };

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// extra: más ítems de entrada, cada uno con su json y sus binarios
async function correrNodo(nombre, { json = {}, binarios = {}, nodos = {}, extra = [] } = {}) {
  const nodo = armado().nodes.find(n => n.name === nombre);
  if (!nodo) throw new Error(`No existe el nodo "${nombre}"`);
  const entradas = [binarios, ...extra.map(e => e.binarios || {})];
  const items = entradas.map((bs, i) => ({
    json: i ? extra[i - 1].json || {} : conToken(json),
    binary: Object.fromEntries(
      Object.entries(bs).map(([k, b]) => [k, { fileName: b.fileName, fileSize: String(Buffer.byteLength(b.texto)) }]),
    ),
  }));
  const $input = { first: () => items[0], all: () => items };
  const $ = n => ({
    isExecuted: n in nodos,
    first: () => {
      if (!(n in nodos)) throw new Error(`Falta simular el nodo "${n}"`);
      return { json: conToken(nodos[n]), binary: {} };
    },
  });
  const contexto = {
    helpers: {
      getBinaryDataBuffer: async (i, clave) => Buffer.from(entradas[i][clave].texto, 'utf8'),
      prepareBinaryData: async (datos, fileName, mimeType) => ({ texto: datos.toString('utf8'), fileName, mimeType }),
      httpRequest: async () => {
        throw new Error('sin internet en las pruebas');
      },
    },
  };
  const r = await new AsyncFunction('$', '$input', '$json', nodo.parameters.jsCode).call(contexto, $, $input, json);
  return r[0];
}

// Funciones sueltas definidas con "const nombre = ..." en un nodo, para probarlas aparte
function funcionesDe(nombre, funciones) {
  const codigo = armado().nodes.find(n => n.name === nombre).parameters.jsCode;
  return Object.fromEntries(
    funciones.map(f => {
      const m = codigo.match(new RegExp(`^const ${f} = [\\s\\S]*?;\\n(?=[\\w/])`, 'm'));
      if (!m) throw new Error(`No encontré ${f} en "${nombre}"`);
      return [f, new Function(`${m[0]}return ${f};`)()];
    }),
  );
}

module.exports = { correrNodo, funcionesDe, armado, RAIZ };
