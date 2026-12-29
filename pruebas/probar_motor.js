// Captura cómo reacciona hoy scripts/claude_code.js a lo que puede contestar Claude Code: sesión vencida, límite del plan, respuesta vacía o rota.
// Usa un claude de mentira que arma en una carpeta temporal: no gasta tu plan. El camino normal está en probar_claude_code.js.
// Uso: node pruebas/probar_motor.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { ver, iguales, bug, fin } = require('./comprobar.js');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'claude_code.js');
const WINDOWS = process.platform === 'win32';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv motor '));
const f = n => path.join(dir, n);

// Anota lo que recibe y contesta lo que diga contesta.json: { partes: [base64, ...], error, codigo }
fs.writeFileSync(
  f('falso.js'),
  `const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
const { partes, error = '', codigo = 0 } = JSON.parse(fs.readFileSync(path.join(__dirname, 'contesta.json'), 'utf8'));
let entrada = '';
process.stdin.setEncoding('utf8').on('data', d => { entrada += d; }).on('end', async () => {
  const sistema = fs.readFileSync(args[args.indexOf('--system-prompt-file') + 1], 'utf8');
  fs.writeFileSync(path.join(__dirname, 'recibio.json'), JSON.stringify({ args, entrada, sistema, carpeta: process.cwd(), habia: fs.readdirSync('.') }));
  process.stderr.write(error);
  for (const p of partes) {
    process.stdout.write(Buffer.from(p, 'base64'));
    await new Promise(r => setTimeout(r, 300));
  }
  process.exitCode = codigo;
});
`,
);
const claude = f(WINDOWS ? 'claude.cmd' : 'claude');
fs.writeFileSync(claude, WINDOWS ? '@node "%~dp0falso.js" %*\r\n' : '#!/bin/sh\nexec node "$(dirname "$0")/falso.js" "$@"\n', {
  mode: 0o755,
});

const PEDIDO = {
  system: 'Reglas con "comillas", 100 % y acentos: ñandú & <b>',
  user: 'CV FUENTE\n# Ana\n"comillas" %PATH% ^ | á é ñ €',
  schema: { type: 'object', properties: { cv: { type: 'string' } } },
  model: 'claude-sonnet-5-5',
};
function correr(contesta, idioma = 'es') {
  fs.writeFileSync(f('contesta.json'), JSON.stringify(contesta));
  fs.writeFileSync(f('pedido.json'), JSON.stringify(PEDIDO));
  const salida = execFileSync(process.execPath, [SCRIPT, f('pedido.json'), '--idioma', idioma], {
    env: { ...process.env, CV_CLAUDE_BIN: claude },
    encoding: 'utf8',
  });
  return JSON.parse(salida);
}
const partes = x => [Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64')];
const bien = extra => ({ type: 'result', subtype: 'success', is_error: false, result: '', ...extra });

try {
  let r = correr({ partes: partes(bien({ structured_output: { cv: 'programación' }, total_cost_usd: 0.05 })) });
  iguales('contesta: el texto y el costo', [r.ok, r.texto, r.costo_usd], [true, '{"cv":"programación"}', 0.05]);
  const recibio = JSON.parse(fs.readFileSync(f('recibio.json'), 'utf8'));
  iguales('a Claude le llega el pedido sin cambios', [recibio.sistema, recibio.entrada], [PEDIDO.system, PEDIDO.user]);
  const valor = n => recibio.args[recibio.args.indexOf(n) + 1];
  iguales(
    'a Claude le llega el formato y el modelo',
    [JSON.parse(valor('--json-schema')), valor('--model')],
    [PEDIDO.schema, PEDIDO.model],
  );
  iguales(
    'corre sin herramientas ni configuración',
    recibio.args.filter(a => a.startsWith('-')),
    [
      '-p',
      '--output-format',
      '--system-prompt-file',
      '--tools',
      '--restricted',
      '--safe-mode',
      '--strict-mcp-config',
      '--disable-slash-commands',
      '--no-session-persistence',
      '--json-schema',
      '--model',
    ],
  );
  iguales('corre en una carpeta vacía, que después se borra', [recibio.habia, fs.existsSync(recibio.carpeta)], [['sistema.txt'], false]);
  ver('el pedido se borra', !fs.existsSync(f('pedido.json')));
  r = correr({ partes: partes(bien({ result: '{"cv":1}' })) });
  iguales('sin structured_output usa el texto', [r.ok, r.texto], [true, '{"cv":1}']);

  // Un acento son dos bytes: si caen en dos envíos distintos, cada mitad se lee sola
  const entero = Buffer.from(JSON.stringify(bien({ structured_output: { cv: 'programación' } })));
  const corte = entero.indexOf(Buffer.from('ó')) + 1;
  r = correr({ partes: [entero.subarray(0, corte), entero.subarray(corte)].map(x => x.toString('base64')) });
  bug('un acento que llega partido en dos envíos sale roto en el CV', r.texto, '{"cv":"programaci\ufffd\ufffdn"}');

  const falla = (motivo, extra = {}) => correr({ partes: partes({ ...bien({ result: motivo }), is_error: true, ...extra }) });
  for (const [que, motivo, dice] of /** @type {[string, string, RegExp][]} */ ([
    ['sesión vencida', 'OAuth token has expired', /claude auth login/],
    ['sin iniciar sesión', 'Please run /login', /claude auth login/],
    ['clave rechazada', 'authentication_error', /claude auth login/],
    ['límite del plan', 'Claude usage limit reached', /[Ll]ímite/],
    ['otro error', 'Algo raro', /Algo raro/],
  ])) {
    r = falla(motivo);
    ver(`${que}: avisa con el motivo`, r.ok === false && dice.test(r.message) && r.message.includes(motivo), JSON.stringify(r));
  }
  r = correr({ partes: partes(bien({ subtype: 'error_max_turns' })) });
  ver('si no terminó bien, avisa aunque no diga que es un error', r.ok === false && /error_max_turns/.test(r.message), JSON.stringify(r));
  r = correr({ partes: partes(bien({})) });
  ver('respuesta vacía: avisa', r.ok === false && r.message.length > 10, JSON.stringify(r));
  r = correr({ partes: partes('esto no es JSON'), error: 'se rompió algo', codigo: 3 });
  ver(
    'salida que no es JSON: avisa con el código y lo que dijo',
    r.ok === false && /3/.test(r.message) && /se rompió algo/.test(r.message),
    JSON.stringify(r),
  );
  r = correr({ partes: [], error: '' });
  ver('sin ninguna salida: avisa', r.ok === false, JSON.stringify(r));
  fs.writeFileSync(f('contesta.json'), '{}');
  r = JSON.parse(execFileSync(process.execPath, [SCRIPT, f('no_esta.json')], { encoding: 'utf8' }));
  ver('sin el archivo del pedido: avisa', r.ok === false && /ENOENT/.test(r.message), JSON.stringify(r));
} finally {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
fin();
