// Verifica el workflow armado por fuente_workflow/assemble.py: que el código de cada nodo Code compile,
// que no quede el marcador de la carpeta y que las conexiones apunten a nodos que existen.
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

if (errores.length) {
  errores.forEach(e => console.log('ERROR ' + e));
  process.exit(1);
}
console.log(`Workflow OK: ${w.nodes.length} nodos, ${w.nodes.filter(n => n.type === 'n8n-nodes-base.code').length} nodos Code.`);
