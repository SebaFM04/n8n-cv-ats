// Verifica el workflow armado por fuente_workflow/assemble.py: que el código de cada nodo Code compile,
// que no quede el marcador de la carpeta, que las conexiones apunten a nodos que existen y que todo lo que puede fallar avise el motivo.
// Uso: node pruebas/verificar_workflow.js [workflow.json]
const fs = require('fs');
const path = require('path');

const archivo = path.resolve(process.argv[2] || path.join(__dirname, '..', 'workflow_cv_ats.json'));
const w = JSON.parse(fs.readFileSync(archivo, 'utf8'));
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const errores = [];
const nombres = new Set(w.nodes.map(n => n.name));

for (const n of w.nodes) {
  if (n.type === 'n8n-nodes-base.code') {
    try {
      new AsyncFunction('$', '$input', '$json', n.parameters.jsCode);
    } catch (e) {
      errores.push(`El código de "${n.name}" no compila: ${e.message}`);
    }
  }
  if (JSON.stringify(n.parameters).includes('__CARPETA_PROYECTO__')) errores.push(`"${n.name}" quedó sin la ruta del proyecto`);
}
const conEntrada = new Set();
for (const [origen, salidas] of Object.entries(w.connections)) {
  if (!nombres.has(origen)) errores.push(`Conexión desde un nodo que no existe: "${origen}"`);
  for (const salida of salidas.main || [])
    for (const c of salida || []) {
      if (!nombres.has(c.node)) errores.push(`"${origen}" apunta a un nodo que no existe: "${c.node}"`);
      conEntrada.add(c.node);
    }
}
for (const n of w.nodes) {
  if (!n.type.endsWith('.webhook') && !conEntrada.has(n.name)) errores.push(`"${n.name}" no recibe ninguna conexión`);
}
// Lo de scripts/comunes.js solo está donde el nodo lo pide con /*COMUNES*/. Si falta, compila igual y falla recién al usarlo
const comunes = Object.keys(require('../scripts/comunes.js'));
for (const n of w.nodes) {
  const codigo = n.type === 'n8n-nodes-base.code' ? n.parameters.jsCode : '';
  const faltan = comunes.filter(c => new RegExp(`\\b${c}\\b`).test(codigo) && !codigo.includes(`const ${c} = `));
  if (faltan.length) errores.push(`"${n.name}" usa ${faltan.join(', ')} y le falta /*COMUNES*/`);
}
// Un nodo que falla sin salida de error deja a la página con "Error in workflow" en vez del motivo
const PUEDEN_FALLAR = ['code', 'readWriteFile', 'executeCommand', 'httpRequest'];
for (const n of w.nodes) {
  if (!PUEDEN_FALLAR.includes(n.type.replace('n8n-nodes-base.', ''))) continue;
  const salidas = (w.connections[n.name] || {}).main || [];
  // "Guardar cv.json e informe.md" pasa los errores al nodo siguiente, que los revisa
  const avisa = n.onError === 'continueErrorOutput' ? (salidas[1] || []).length : n.onError === 'continueRegularOutput';
  if (!avisa) errores.push(`"${n.name}" puede fallar y no va a "Responder error"`);
}
// La oferta y el CV pasan por todos los nodos: una corrida guardada los deja copiados en la base de n8n
const { saveDataSuccessExecution, saveDataErrorExecution, saveManualExecutions, saveExecutionProgress } = w.settings;
if (
  saveDataSuccessExecution !== 'none' ||
  saveDataErrorExecution !== 'none' ||
  saveManualExecutions !== false ||
  saveExecutionProgress !== false
)
  errores.push('El flow guarda las corridas en la base de n8n');

if (errores.length) {
  errores.forEach(e => console.log('ERROR ' + e));
  process.exit(1);
}
console.log(`Workflow OK: ${w.nodes.length} nodos, ${w.nodes.filter(n => n.type === 'n8n-nodes-base.code').length} nodos Code.`);
