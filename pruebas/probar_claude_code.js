// Prueba scripts/claude_code.js con el Claude Code falso de pruebas/claude_falso (no usa tu plan ni la API).
// Uso: node pruebas/probar_claude_code.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const script = path.join(__dirname, '..', 'scripts', 'claude_code.js');
const falso = path.join(__dirname, 'claude_falso', process.platform === 'win32' ? 'claude.cmd' : 'claude');
let fallas = 0;
const revisar = (ok, texto) => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${texto}`);
  if (!ok) fallas++;
};

function correr(bin, pedido) {
  const archivo = path.join(os.tmpdir(), `pedido_prueba_${process.pid}_${Date.now()}.json`);
  fs.writeFileSync(archivo, JSON.stringify(pedido));
  const salida = execFileSync(process.execPath, [script, archivo], { env: { ...process.env, CV_CLAUDE_BIN: bin }, encoding: 'utf8' });
  return { r: JSON.parse(salida), quedoArchivo: fs.existsSync(archivo) };
}

const pedido = {
  system: 'Prompt con "comillas", espacios & símbolos raros %PATH% ^ < >',
  user: 'CV FUENTE EN MARKDOWN (única fuente de verdad):\n# Juana Ejemplo',
  schema: { type: 'object', properties: { cv: { type: 'object' } }, required: ['cv'] },
  model: 'claude-sonnet-5-5',
};

const a = correr(falso, pedido);
revisar(a.r.ok === true, `responde ok con el Claude falso${a.r.ok ? '' : ': ' + a.r.message}`);
let datos = {};
try {
  datos = JSON.parse(a.r.texto || '');
} catch {
  /* lo marca abajo */
}
revisar(Boolean(datos.cv && datos.informe), 'el texto trae cv e informe');
revisar(!a.quedoArchivo, 'borra el archivo del pedido');

const b = correr(path.join(os.tmpdir(), 'no_existe_claude_xyz'), pedido);
revisar(b.r.ok === false && /No encontré Claude Code|No pude ejecutar/.test(b.r.message), 'avisa claro si Claude Code no está instalado');

console.log(fallas ? `\n${fallas} pruebas fallaron.` : '\nTodo OK.');
process.exit(fallas ? 1 : 0);
