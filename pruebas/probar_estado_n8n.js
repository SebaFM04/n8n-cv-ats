// Prueba scripts/estado_n8n.js sin n8n: con bases de mentira, comprueba cuándo crea la cuenta de administrador y cuándo hay que cargar el flow.
// Trabaja en una carpeta temporal nueva, que queda ahí (pesa poco y el sistema la limpia).
// Uso: node pruebas/probar_estado_n8n.js
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawnSync, spawn } = require('child_process');
const { DatabaseSync } = require('node:sqlite');

const RAIZ = path.join(__dirname, '..');
let fallas = 0;
const ver = (nombre, ok, detalle = '') => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${String(detalle).slice(0, 300)}`}`);
  if (!ok) fallas++;
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv estado ')); // con un espacio, como puede tener la carpeta de cualquiera

// Cada caso usa su copia del proyecto con lo justo: acceso_n8n.txt se escribe ahí y no en la carpeta de quien corre la prueba
let numero = 0;
function proyecto() {
  const dir = path.join(tmp, `proyecto ${++numero}`);
  fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });
  for (const f of ['estado_n8n.js', 'textos.js', 'textos_node.js'])
    fs.copyFileSync(path.join(RAIZ, 'scripts', f), path.join(dir, 'scripts', f));
  fs.mkdirSync(path.join(dir, 'idiomas'));
  for (const f of ['es.json', 'en.json']) fs.copyFileSync(path.join(RAIZ, 'idiomas', f), path.join(dir, 'idiomas', f));
  return { dir, acceso: path.join(dir, 'acceso_n8n.txt') };
}
// Un n8n de mentira que solo tiene bcryptjs
const bin = path.join(tmp, 'npm');
fs.mkdirSync(path.join(bin, 'node_modules', 'n8n', 'node_modules', 'bcryptjs'), { recursive: true });
fs.writeFileSync(path.join(bin, 'node_modules', 'n8n', 'package.json'), '{"name":"n8n"}');
fs.writeFileSync(
  path.join(bin, 'node_modules', 'n8n', 'node_modules', 'bcryptjs', 'index.js'),
  'exports.hashSync = (c, n) => `$2b$${n}$DE-${Buffer.from(c).toString("hex")}`;',
);

const CON_CUENTA = { email: 'alguien@ejemplo.com', password: '$2b$10$x' };
function base(nombre, { email = null, password = null, flow } = {}) {
  const dir = path.join(tmp, nombre, '.n8n');
  fs.mkdirSync(dir, { recursive: true });
  const b = new DatabaseSync(path.join(dir, 'database.sqlite'));
  b.exec('create table user (email text, password text, roleSlug text); create table workflow_entity (id text, active int, meta text)');
  b.prepare('insert into user values (?, ?, ?)').run(email, password, 'global:owner');
  if (flow) b.prepare('insert into workflow_entity values (?, ?, ?)').run('cvAtsWorkflow001', flow.active, flow.meta);
  b.close();
  return path.dirname(dir);
}
const entorno = (datos, extra = {}) => {
  const e = { ...process.env, N8N_USER_FOLDER: datos, CV_IDIOMA: 'es' };
  for (const k of Object.keys(e)) if (/^path$/i.test(k)) delete e[k]; // en Windows puede llamarse Path
  return { ...e, PATH: bin, ...extra };
};
function correr(p, datos, args, extra) {
  const r = spawnSync(process.execPath, [path.join(p.dir, 'scripts', 'estado_n8n.js'), ...args], {
    env: entorno(datos, extra),
    encoding: 'utf8',
  });
  return {
    codigo: r.status,
    texto: r.stdout,
    error: r.stderr,
    vars: Object.fromEntries(
      r.stdout
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .map(l => [l.split('=')[0], l.slice(l.indexOf('=') + 1)]),
    ),
  };
}
const hashDe = clave => `$2b$10$DE-${Buffer.from(clave).toString('hex')}`;
const leerClave = p => (/(?:Clave|Password): (\S+)/.exec(fs.readFileSync(p.acceso, 'utf8')) || [])[1];

(async () => {
  // ----- Cuenta de administrador
  const datos = base('sin cuenta');
  let p = proyecto();
  let r = correr(p, datos, ['cuenta']);
  const clave = fs.existsSync(p.acceso) ? leerClave(p) : '';
  ver(
    'sin cuenta: pide que n8n la cree',
    r.codigo === 0 && r.vars.N8N_INSTANCE_OWNER_MANAGED_BY_ENV === 'true' && r.vars.N8N_INSTANCE_OWNER_EMAIL === 'editor@cv.local',
    r.texto + r.error,
  );
  ver(
    'la clave cumple lo que pide n8n y es la del archivo',
    /^[\w-]{24}$/.test(clave) && /\d/.test(clave) && /[A-Z]/.test(clave) && r.vars.N8N_INSTANCE_OWNER_PASSWORD_HASH === hashDe(clave),
    r.texto,
  );
  ver('a n8n solo le llega el hash, no la clave', Boolean(clave) && !r.texto.includes(clave));
  ver('no avisa nada de más', r.error === '', r.error);
  r = correr(p, datos, ['cuenta']);
  ver(
    'si n8n no llegó a crearla, la próxima vez usa la misma clave',
    leerClave(p) === clave && r.vars.N8N_INSTANCE_OWNER_PASSWORD_HASH === hashDe(clave),
  );
  p = proyecto();
  correr(p, datos, ['cuenta'], { CV_IDIOMA: 'en' });
  ver(
    'otra instalación: otra clave, y el archivo en inglés',
    leerClave(p) !== clave && /Password: /.test(fs.readFileSync(p.acceso, 'utf8')),
  );
  for (const [nombre, d] of [
    ['con cuenta', CON_CUENTA],
    ['con mail y sin clave (SSO)', { ...CON_CUENTA, password: null }],
    ['con clave y sin mail', { ...CON_CUENTA, email: null }],
  ]) {
    p = proyecto();
    r = correr(p, base(nombre, d), ['cuenta']);
    ver(`${nombre}: no toca nada`, r.codigo === 0 && r.texto === '' && !fs.existsSync(p.acceso), r.texto + r.error);
  }
  const rota = path.join(tmp, 'rota');
  fs.mkdirSync(path.join(rota, '.n8n'), { recursive: true });
  fs.writeFileSync(path.join(rota, '.n8n', 'database.sqlite'), 'esto no es una base');
  for (const [nombre, d, extra] of [
    ['base ilegible', rota],
    ['sin base', path.join(tmp, 'nada')],
    ['sin n8n', datos, { PATH: tmp }],
  ]) {
    p = proyecto();
    r = correr(p, d, ['cuenta'], extra);
    ver(
      `${nombre}: no crea nada y avisa`,
      r.codigo === 1 && r.texto === '' && !fs.existsSync(p.acceso) && /No pude crear la cuenta/.test(r.error),
      r.texto + r.error,
    );
  }
  p = proyecto();
  fs.mkdirSync(p.acceso); // hay una carpeta con ese nombre: no se puede escribir
  r = correr(p, datos, ['cuenta']);
  ver('si no puede guardar la clave, no crea la cuenta', r.codigo === 1 && r.texto === '', r.texto);

  // ----- Flow cargado
  p = proyecto();
  const flow = path.join(tmp, 'flow.json');
  fs.writeFileSync(flow, JSON.stringify({ id: 'cvAtsWorkflow001', meta: { huella: 'abc' } }));
  const codigo = (nombre, f) => correr(p, base(nombre, { flow: f }), ['flow', flow]).codigo;
  ver('mismo flow: no hay que cargarlo', codigo('f1', { active: 1, meta: '{"huella":"abc"}' }) === 0);
  ver('flow de otra versión: hay que cargarlo', codigo('f2', { active: 1, meta: '{"huella":"otra"}' }) === 3);
  ver('flow de antes de las huellas: hay que cargarlo', codigo('f3', { active: 1, meta: null }) === 3);
  ver('mismo flow sin publicar: hay que cargarlo', codigo('f4', { active: 0, meta: '{"huella":"abc"}' }) === 3);
  ver('sin flow: hay que cargarlo', codigo('f5') === 3);
  ver('base ilegible: no se sabe, no se toca', correr(p, rota, ['flow', flow]).codigo === 1);

  // ----- ¿Ya está abierto?
  const s = net.createServer().listen(0, '127.0.0.1');
  await new Promise(ok => s.on('listening', ok));
  const puerto = s.address().port;
  const abierto = () =>
    new Promise(ok =>
      spawn(process.execPath, [path.join(p.dir, 'scripts', 'estado_n8n.js'), 'abierto'], {
        env: entorno(datos, { N8N_PORT: String(puerto) }),
      }).on('exit', ok),
    );
  ver('puerto ocupado: ya está abierto', (await abierto()) === 0);
  await new Promise(ok => s.close(ok));
  ver('puerto libre: no está abierto', (await abierto()) === 1);

  console.log(fallas ? `${fallas} falla(s)` : 'Todo OK');
  process.exit(fallas ? 1 : 0);
})();
