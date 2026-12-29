// Lo que iniciar_n8n.bat y actualizar.ps1 necesitan saber de n8n antes de arrancarlo. La base se abre solo para leer: nunca se escribe.
//   node scripts/estado_n8n.js abierto              sale con 0 si ya hay algo en el puerto de n8n
//   node scripts/estado_n8n.js flow <flow.json>     sale con 0 si ese flow es el que tiene cargado n8n, 3 si es otro y 1 si no se pudo saber
//   node scripts/estado_n8n.js cuenta               si n8n no tiene cuenta de administrador, imprime las variables que la crean
//
// Por qué la cuenta: mientras no exista, n8n deja que la cree cualquiera, sin pedir nada. Alcanza con un formulario mandado por otra web
// abierta en el navegador, y quien entra al editor puede correr comandos en la PC. La clave es al azar y queda en acceso_n8n.txt.
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const ACCESO = path.join(RAIZ, 'acceso_n8n.txt'); // está en .gitignore y el actualizador no lo toca
const EMAIL = 'editor@cv.local'; // inventado: n8n pide uno, pero no manda nada
const FLOW = 'cvAtsWorkflow001';

function leerBase(leer) {
  const { DatabaseSync } = require('node:sqlite');
  const archivo = path.join(process.env.N8N_USER_FOLDER || os.homedir(), '.n8n', 'database.sqlite');
  if (!fs.existsSync(archivo)) throw new Error('n8n todavía no tiene base');
  const base = new DatabaseSync(archivo, { readOnly: true });
  try {
    return leer(base);
  } finally {
    base.close();
  }
}

// assemble.py pone en meta.huella un resumen de todo el flow. Se compara eso y no los nodos: si alguien lo ajustó a mano
// en el editor, sus cambios quedan hasta la próxima versión
function flowCargado(archivo) {
  const { huella } = JSON.parse(fs.readFileSync(archivo, 'utf8')).meta;
  const fila = leerBase(b => b.prepare('select meta, active from workflow_entity where id = ?').get(FLOW));
  if (!fila || !fila.active || !fila.meta) return false;
  return JSON.parse(fila.meta).huella === huella;
}

// Igual que n8n: hay cuenta si el dueño tiene clave. Su marca isInstanceOwnerSetUp no sirve: queda en true aunque se borre la cuenta con
// "n8n user-management:reset". Con mail y sin clave puede ser un acceso por SSO: tampoco se toca
const sinCuenta = () =>
  leerBase(b => {
    const duenos = b.prepare('select email, password from user where roleSlug = ?').all('global:owner');
    return duenos.length === 1 && !duenos[0].email && !duenos[0].password;
  });

// n8n pide 8 letras o más, con un número y una mayúscula
function nuevaClave() {
  let clave;
  do clave = crypto.randomBytes(18).toString('base64url');
  while (!/\d/.test(clave) || !/[A-Z]/.test(clave));
  return clave;
}
function claveGuardada() {
  try {
    return (/(?<![\w-])[\w-]{24}(?![\w-])/.exec(fs.readFileSync(ACCESO, 'utf8')) || [])[0];
  } catch {
    return undefined;
  }
}

// bcrypt viene con n8n: se usa el suyo, así no hay que instalar nada
function bcrypt() {
  for (const carpeta of String(process.env.PATH || process.env.Path || '').split(path.delimiter)) {
    const paquete = path.join(carpeta.replace(/"/g, ''), 'node_modules', 'n8n', 'package.json');
    if (carpeta && fs.existsSync(paquete)) return require('module').createRequire(paquete)('bcryptjs');
  }
  throw new Error('no encontré n8n');
}

function cuenta() {
  if (!sinCuenta()) return [];
  const { hashSync } = bcrypt();
  const clave = claveGuardada() || nuevaClave();
  // Primero el archivo: si no se puede escribir, no se crea una cuenta a la que después nadie podría entrar
  const T = require('./textos_node.js').deVentana();
  fs.writeFileSync(ACCESO, T('ventana.acceso', { email: EMAIL, clave }).replace(/\r?\n/g, '\r\n') + '\r\n');
  if (claveGuardada() !== clave) throw new Error('acceso_n8n.txt quedó mal escrito');
  return [
    'N8N_INSTANCE_OWNER_MANAGED_BY_ENV=true',
    `N8N_INSTANCE_OWNER_EMAIL=${EMAIL}`,
    'N8N_INSTANCE_OWNER_FIRST_NAME=CV',
    'N8N_INSTANCE_OWNER_LAST_NAME=Editor',
    `N8N_INSTANCE_OWNER_PASSWORD_HASH=${hashSync(clave, 10)}`,
  ];
}

const abierto = (puerto = Number(process.env.N8N_PORT) || 5678) =>
  new Promise(ok => {
    const c = net.connect(puerto, '127.0.0.1');
    const fin = r => {
      c.destroy();
      ok(r);
    };
    c.on('connect', () => fin(true))
      .on('error', () => fin(false))
      .setTimeout(1500, () => fin(false));
  });

module.exports = { flowCargado, sinCuenta, cuenta, abierto, nuevaClave, EMAIL };
if (require.main === module) {
  process.removeAllListeners('warning'); // node:sqlite avisa que es experimental
  const [que, archivo] = process.argv.slice(2);
  (async () => {
    if (que === 'abierto') return (await abierto()) ? 0 : 1;
    if (que === 'flow') return flowCargado(archivo) ? 0 : 3;
    if (que === 'cuenta') {
      for (const l of cuenta()) console.log(l);
      return 0;
    }
    return 1;
  })().then(
    c => {
      process.exitCode = c;
    },
    e => {
      if (que === 'cuenta') console.error(require('./textos_node.js').deVentana()('ventana.sin_cuenta'));
      if (process.env.CV_DETALLE) console.error(e);
      process.exitCode = 1;
    },
  );
}
