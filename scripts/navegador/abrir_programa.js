// Lo corre el navegador cuando tocás "Abrir el programa" en la extensión (se llama "native messaging"). Solo sabe hacer una cosa: abrir
// iniciar_n8n.bat de esta carpeta. No acepta rutas ni comandos, y el navegador solo deja llamarlo a nuestra extensión
// (chromium.json y firefox.json). El mensaje viaja por la entrada y la salida: 4 bytes con el largo y después el JSON.
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

// abrir.bat lo mantiene tomado mientras corre: así un segundo clic no abre dos programas
const TESTIGO = path.join(os.tmpdir(), 'cv-postulaciones-abriendo.lock');
const tomado = () => {
  try {
    fs.closeSync(fs.openSync(TESTIGO, 'r+'));
    return false;
  } catch (e) {
    return e.code !== 'ENOENT';
  }
};
const contesta = () =>
  new Promise(ok => {
    const c = net.connect(5678, '127.0.0.1');
    const fin = r => {
      c.destroy();
      ok(r);
    };
    c.on('connect', () => fin(true))
      .on('error', () => fin(false))
      .setTimeout(1500, () => fin(false));
  });
// Lo abre el Explorador, como un doble clic. Si lo abriera este proceso, Firefox lo cerraría junto con él. Por lo mismo hay que esperar a
// que explorer.exe termine de pasarle el pedido al Explorador que ya está abierto (siempre sale con código 1, no dice nada)
const lanzar = () =>
  new Promise((ok, mal) => {
    spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe'), [path.join(__dirname, 'abrir.bat')], { stdio: 'ignore' })
      .on('error', mal)
      .on('exit', ok);
    setTimeout(ok, 15000);
  });

async function atender(mensaje, { abierto = contesta, abriendo = tomado, abrir = lanzar } = {}) {
  if (!mensaje || mensaje.accion !== 'abrir') return { ok: false };
  if (await abierto()) return { ok: true, estado: 'abierto' };
  if (!abriendo()) await abrir();
  return { ok: true, estado: 'abriendo' };
}
function leer(datos) {
  if (datos.length < 4) return undefined;
  const largo = datos.readUInt32LE(0);
  if (largo > 1000) return null;
  if (datos.length < 4 + largo) return undefined; // falta que llegue el resto
  try {
    return JSON.parse(datos.subarray(4, 4 + largo).toString('utf8'));
  } catch {
    return null;
  }
}
function armar(respuesta) {
  const t = Buffer.from(JSON.stringify(respuesta));
  const largo = Buffer.alloc(4);
  largo.writeUInt32LE(t.length);
  return Buffer.concat([largo, t]);
}

module.exports = { atender, leer, armar };
// conectar.bat lo llama con "abrir"; el navegador le pasa otros argumentos y manda el pedido por la entrada
if (require.main === module && process.argv[2] === 'abrir')
  atender({ accion: 'abrir' }).then(
    r => process.exit(r.ok ? 0 : 1),
    () => process.exit(1),
  );
else if (require.main === module) {
  let datos = Buffer.alloc(0);
  const recibir = async d => {
    datos = Buffer.concat([datos, d]);
    const m = leer(datos);
    if (m === undefined) return;
    process.stdin.off('data', recibir);
    const r = await atender(m).catch(() => ({ ok: false }));
    process.stdout.write(armar(r), () => process.exit());
  };
  process.stdin.on('data', recibir).on('end', () => process.exit());
}
