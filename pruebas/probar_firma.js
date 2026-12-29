// Prueba la firma y la publicación de la extensión de Firefox contra una API de Mozilla simulada, sin internet ni claves reales.
// Uso: node pruebas/probar_firma.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const { createHash, createHmac } = require('crypto');
const { firmar } = require('../.github/firmar_extension.js');
const { publicar } = require('../.github/publicar_extension.js');
const { empaquetar, ID_FIREFOX, SITIO } = require('../scripts/empaquetar_extension.js');

let fallas = 0;
const ver = (nombre, ok, detalle = '') => {
  if (!ok) fallas++;
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${String(detalle).slice(0, 400)}`}`);
};
const SECRETO = 'secreto-de-prueba';
const FIRMADO = Buffer.from('PK contenido META-INF/mozilla.rsa fin');

// Mozilla simulada. opciones: existe (ya tiene la versión), demora (consultas antes de firmar), invalida, estado, archivo, afuera (el archivo está en otro sitio)
async function mozilla(opciones) {
  const visto = { pedidos: [], subida: '', claves: [], afuera: null };
  let faltan = opciones.demora || 0;
  const otro = http.createServer((q, r) => {
    visto.afuera = q.headers.authorization || 'sin clave';
    r.end(FIRMADO);
  });
  await new Promise(ok => otro.listen(0, '127.0.0.1', ok));
  const s = http.createServer(async (q, r) => {
    const cuerpo = Buffer.concat(await q.toArray()).toString('latin1');
    const url = decodeURIComponent(q.url);
    visto.pedidos.push(`${q.method} ${url}`);
    const json = (x, c = 200) => {
      r.writeHead(c, { 'Content-Type': 'application/json' });
      r.end(JSON.stringify(x));
    };
    const [, token = ''] = (q.headers.authorization || '').split('JWT ');
    const [a, b, firma] = token.split('.');
    if (createHmac('sha256', SECRETO).update(`${a}.${b}`).digest('base64url') !== firma)
      return json({ detail: 'Error decoding signature.' }, 401);
    const datos = JSON.parse(Buffer.from(b, 'base64url'));
    visto.claves.push(datos);
    const version = () =>
      json({
        id: 77,
        file: {
          status: opciones.estado || (faltan-- > 0 ? 'unreviewed' : 'public'),
          url: opciones.afuera ? `http://127.0.0.1:${otro.address().port}/f.xpi` : `http://127.0.0.1:${s.address().port}/f.xpi`,
        },
      });
    if (url.endsWith(`/versions/v1.0.1/`)) return opciones.existe ? version() : json({ detail: 'Not found.' }, 404);
    if (url.endsWith('/addons/upload/')) {
      visto.subida = cuerpo;
      return json({ uuid: 'u1', processed: false }, 201);
    }
    if (url.endsWith('/upload/u1/'))
      return json({ uuid: 'u1', processed: true, valid: !opciones.invalida, validation: { messages: ['algo mal'] } });
    if (q.method === 'PUT' && url.endsWith(`/addon/${ID_FIREFOX}/`))
      return cuerpo === '{"version":{"upload":"u1"}}' ? json({ version: { id: 77 } }) : json({}, 400);
    if (url.endsWith('/versions/77/')) return version();
    if (url === '/f.xpi') return r.end(opciones.archivo || FIRMADO);
    json({}, 500);
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  return {
    visto,
    api: `http://127.0.0.1:${s.address().port}/api/v5/`,
    cerrar: () => {
      for (const x of [s, otro]) {
        x.closeAllConnections();
        x.close();
      }
    },
  };
}
async function probar(opciones = {}, extra = {}) {
  const m = await mozilla(opciones);
  let xpi;
  let error = '';
  try {
    xpi = await firmar({
      version: '1.0.1',
      zip: empaquetar().zip,
      clave: 'user:1:2',
      secreto: SECRETO,
      api: m.api,
      cada: 10,
      espera: 400,
      log() {},
      ...extra,
    });
  } catch (e) {
    error = e.message;
  }
  m.cerrar();
  return { ...m.visto, xpi, error };
}

(async () => {
  let r = await probar({ demora: 3 });
  ver(
    'versión nueva: sube, espera y baja el firmado',
    r.xpi && r.xpi.equals(FIRMADO) && /name="channel"\r\n\r\nunlisted/.test(r.subida) && r.subida.includes('"update_url"'),
    r.error,
  );
  ver(
    'cada pedido lleva una clave distinta que vence en menos de 5 minutos',
    new Set(r.claves.map(c => c.jti)).size === r.claves.length && r.claves.every(c => c.iss === 'user:1:2' && c.exp - c.iat <= 300),
  );
  r = await probar({ existe: true, demora: 2 });
  ver('si Mozilla ya la tenía, la baja sin subirla de nuevo', r.xpi && !r.subida && !r.pedidos.some(p => /^(POST|PUT)/.test(p)), r.error);
  r = await probar({ demora: 1e9 });
  ver('si tarda demasiado, lo dice y se puede reintentar', !r.xpi && /más tarde/.test(r.error), r.error);
  r = await probar({ invalida: true });
  ver(
    'si no pasa la validación, muestra el motivo y no crea la versión',
    /algo mal/.test(r.error) && !r.pedidos.some(p => p.startsWith('PUT')),
    r.error,
  );
  r = await probar({ estado: 'disabled' });
  ver('versión deshabilitada por Mozilla: error', /deshabilitó/.test(r.error), r.error);
  r = await probar({}, { secreto: 'otro' });
  ver('claves mal cargadas: lo dice, sin mostrarlas', /AMO_JWT_SECRET/.test(r.error) && !/otro|user:1:2/.test(r.error), r.error);
  r = await probar({ archivo: Buffer.from('PK sin firma') });
  ver('un archivo sin firmar no se acepta', /no está firmado/.test(r.error), r.error);
  r = await probar({ afuera: true });
  ver('la clave no sale hacia otro sitio', r.xpi && r.afuera === 'sin clave', r.error || r.afuera);
  const sin = spawnSync(process.execPath, [path.join(__dirname, '..', '.github', 'firmar_extension.js'), 'no.xpi'], {
    encoding: 'utf8',
    env: { ...process.env, AMO_JWT_ISSUER: '', AMO_JWT_SECRET: '' },
  });
  ver('sin claves avisa y termina bien', sin.status === 0 && /::notice::/.test(sin.stdout) && !fs.existsSync('no.xpi'), sin.stderr);

  // Publicación
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-pub-'));
  const ghCon = tags => args => {
    if (args[1] === 'list') return JSON.stringify(tags.map(tagName => ({ tagName })));
    fs.writeFileSync(path.join(args[args.indexOf('--dir') + 1], args[args.indexOf('--pattern') + 1]), `xpi de ${args[2]}`);
    return '';
  };
  const leer = d => JSON.parse(fs.readFileSync(path.join(tmp, d, 'extension', 'updates.json'), 'utf8')).addons[ID_FIREFOX].updates;
  publicar(path.join(tmp, 'a'), ghCon(['v1.11.1', 'v1.11.0']));
  ver(
    'sin ninguna firmada: lista vacía y ningún enlace',
    leer('a').length === 0 && fs.readdirSync(path.join(tmp, 'a', 'extension')).join() === 'updates.json',
  );
  publicar(path.join(tmp, 'b'), ghCon(['v2.0.0', 'firefox-v1.0.9', 'firefox-v1.0.10', 'firefox-v1.0.2', 'firefox-vX']));
  const u = leer('b');
  ver(
    'publica la más nueva por número, no por texto',
    u[0].version === '1.0.10' &&
      u[0].update_link === `${SITIO}cv-postulaciones-1.0.10.xpi` &&
      fs.readFileSync(path.join(tmp, 'b', 'extension', 'cv-postulaciones.xpi'), 'utf8') === 'xpi de firefox-v1.0.10',
    JSON.stringify(u),
  );
  ver(
    'el hash es el del archivo publicado',
    u.every(
      x =>
        x.update_hash ===
        `sha256:${createHash('sha256')
          .update(fs.readFileSync(path.join(tmp, 'b', 'extension', path.basename(x.update_link))))
          .digest('hex')}`,
    ),
  );
  let fallo = false;
  try {
    publicar(path.join(tmp, 'c'), () => {
      throw new Error('sin conexión');
    });
  } catch {
    fallo = true;
  }
  ver(
    'si no puede consultar las releases, falla y no publica una lista vacía',
    fallo && !fs.existsSync(path.join(tmp, 'c', 'extension', 'updates.json')),
  );
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fallas ? `${fallas} falla(s)` : 'Todo OK');
  process.exit(fallas ? 1 : 0);
})();
