// Llama a Claude Code en modo no interactivo (claude -p) con la sesión de tu suscripción, en vez de la API.
// Uso: node claude_code.js pedido.json
//   pedido.json = { system, user, schema, model }  (lo escribe el flow y este script lo borra al leerlo)
// Imprime en stdout un JSON: { ok, texto, costo_usd, duracion_ms } o { ok: false, message }.
// Siempre sale con código 0: el nodo siguiente decide si es un error, para que la página reciba el motivo.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const salir = obj => { process.stdout.write(JSON.stringify(obj)); process.exit(0); };

const archivo = process.argv[2];
let pedido;
try {
  pedido = JSON.parse(fs.readFileSync(archivo, 'utf8'));
} catch (e) {
  salir({ ok: false, message: `No pude leer el pedido para Claude Code: ${e.message}` });
} finally {
  try { fs.unlinkSync(archivo); } catch { /* ya no está */ }
}

// Carpeta vacía como directorio de trabajo: así no carga el CLAUDE.md ni la configuración de ningún proyecto
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-claude-'));
// El prompt va por archivo: así no choca con el largo máximo de la línea de comandos ni con las comillas de cmd
const archivoSistema = path.join(dir, 'sistema.txt');
fs.writeFileSync(archivoSistema, pedido.system, 'utf8');
const args = [
  '-p',
  '--output-format', 'json',
  '--system-prompt-file', archivoSistema,
  '--tools', '',                // sin herramientas: solo lee el pedido y responde
  '--restricted',               // ignora la configuración del usuario y del proyecto
  '--safe-mode',                // sin CLAUDE.md, memoria, skills, plugins ni hooks (mantiene el login)
  '--strict-mcp-config',        // sin servidores MCP
  '--disable-slash-commands',   // sin skills
  '--no-session-persistence',   // no guarda la sesión
];
const claude = buscarClaude();
// Con un .cmd (Claude Code instalado por npm en Windows) hace falta cmd.exe, que necesita las comillas a mano.
// El schema no tiene caracteres especiales de cmd (& | < > ^ %), así que alcanza con escapar las comillas.
const citar = x => claude.shell ? `"${String(x).replace(/"/g, '\\"')}"` : x;
if (pedido.schema) args.push('--json-schema', citar(JSON.stringify(pedido.schema)));
if (pedido.model) args.push('--model', pedido.model);

const inicio = Date.now();
let out = '';
let err = '';
let hijo;
try {
  hijo = claude.shell
    ? spawn([`"${claude.ruta}"`, ...args.map(paraCmd)].join(' '), { cwd: dir, windowsHide: true, shell: true })
    : spawn(claude.ruta, args, { cwd: dir, windowsHide: true });
} catch (e) {
  salir({ ok: false, message: noEncontrado(e) });
}
const limite = setTimeout(() => { hijo.kill(); }, 6 * 60 * 1000);
hijo.stdout.on('data', d => { out += d; });
hijo.stderr.on('data', d => { err += d; });
hijo.on('error', e => { clearTimeout(limite); limpiar(); salir({ ok: false, message: noEncontrado(e) }); });
hijo.on('close', codigo => {
  clearTimeout(limite);
  limpiar();
  let r;
  try { r = JSON.parse(out); } catch {
    salir({ ok: false, message: `Claude Code no devolvió JSON (código ${codigo}). ${(err || out).trim().slice(0, 400)}` });
  }
  if (r.is_error || r.subtype !== 'success') {
    const motivo = String(r.result || r.subtype || 'error desconocido');
    if (/authenticat|oauth|log ?in|credential/i.test(motivo))
      salir({ ok: false, message: `Claude Code no tiene la sesión iniciada (${motivo}). Abrí una terminal, corré "claude auth login" y volvé a intentar.` });
    if (/usage limit|rate limit|limit reached/i.test(motivo))
      salir({ ok: false, message: `Llegaste al límite de uso de tu plan de Claude: ${motivo}. Probá más tarde o usá la API key.` });
    salir({ ok: false, message: `Claude Code falló: ${motivo.slice(0, 400)}` });
  }
  const texto = r.structured_output ? JSON.stringify(r.structured_output) : String(r.result || '');
  if (!texto) salir({ ok: false, message: 'Claude Code terminó sin respuesta.' });
  salir({ ok: true, texto, costo_usd: r.total_cost_usd, duracion_ms: Date.now() - inicio });
});
hijo.stdin.end(pedido.user, 'utf8');

function paraCmd(a) {
  if (a === '') return '""';
  return /[\s"]/.test(a) && !a.startsWith('"') ? citar(a) : a;
}

// Busca el ejecutable de Claude Code. CV_CLAUDE_BIN permite indicar la ruta a mano. En Windows puede ser claude.exe (instalador oficial) o claude.cmd (npm).
function buscarClaude() {
  const propio = process.env.CV_CLAUDE_BIN;
  if (propio) return { ruta: propio, shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(propio) };
  if (process.platform !== 'win32') return { ruta: 'claude', shell: false };
  const dirs = (process.env.PATH || '').split(';').filter(Boolean);
  dirs.push(path.join(os.homedir(), '.local', 'bin'), path.join(process.env.APPDATA || '', 'npm'));
  for (const ext of ['.exe', '.cmd']) {
    for (const d of dirs) {
      const r = path.join(d.replace(/"/g, ''), 'claude' + ext);
      if (fs.existsSync(r)) return { ruta: r, shell: ext === '.cmd' };
    }
  }
  return { ruta: 'claude', shell: false };
}
function limpiar() { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* no importa */ } }
function noEncontrado(e) {
  return e && e.code === 'ENOENT'
    ? 'No encontré Claude Code. Instalalo desde https://code.claude.com, iniciá sesión con "claude auth login", o elegí la API key en la página.'
    : `No pude ejecutar Claude Code: ${e && e.message}`;
}
