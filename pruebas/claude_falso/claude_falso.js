// Imita "claude -p --output-format json" para probar el modo Claude Code sin gastar tu plan.
// Devuelve la respuesta de ejemplo (respuesta_claude_local.json si existe) como structured_output.
// Uso: set CV_CLAUDE_BIN=<carpeta del proyecto>\pruebas\claude_falso\claude.cmd antes de iniciar n8n.
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
const valor = n => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
let entrada = '';
process.stdin.on('data', d => {
  entrada += d;
});
process.stdin.on('end', () => {
  const problemas = [];
  if (!args.includes('-p')) problemas.push('falta -p');
  if (valor('--tools') !== '') problemas.push(`--tools tiene que ser vacío y llegó ${JSON.stringify(valor('--tools'))}`);
  const sp = valor('--system-prompt-file');
  if (!sp || !fs.existsSync(sp)) problemas.push('no llegó el archivo del system prompt');
  try {
    JSON.parse(valor('--json-schema'));
  } catch {
    problemas.push('el --json-schema no es JSON válido');
  }
  if (!entrada.includes('CV FUENTE') && !entrada.includes('TEXTO DEL CV')) problemas.push('el pedido no llegó por stdin');
  fs.writeFileSync(path.join(__dirname, 'ultima_llamada.json'), JSON.stringify({ args, largoEntrada: entrada.length, problemas }, null, 2));
  if (problemas.length) {
    console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: true, result: 'Claude falso: ' + problemas.join('; ') }));
    return;
  }
  const dir = path.join(__dirname, '..');
  const local = path.join(dir, 'respuesta_claude_local.json');
  const api = JSON.parse(fs.readFileSync(fs.existsSync(local) ? local : path.join(dir, 'respuesta_claude_ejemplo.json'), 'utf8'));
  const texto = api.content[0].text.replace(/^```(json)?\s*|\s*```$/g, '');
  console.log(
    JSON.stringify({
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: '',
      structured_output: JSON.parse(texto),
      total_cost_usd: 0.05,
    }),
  );
});
