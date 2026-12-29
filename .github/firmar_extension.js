// Manda la extensión a firmar a Mozilla y guarda el .xpi firmado. No aparece en la tienda (canal "unlisted").
// Usa la API de Mozilla directo, sin web-ext: así ningún paquete de terceros corre junto con las claves.
// Uso: AMO_JWT_ISSUER=... AMO_JWT_SECRET=... node .github/firmar_extension.js salida.xpi
// Sin claves no hace nada y termina bien. Si Mozilla ya tiene esta versión (una corrida que se cortó), espera la firma y la baja.
const fs = require('fs');
const { createHmac, randomUUID } = require('crypto');
const { empaquetar, ID_FIREFOX } = require('../scripts/empaquetar_extension.js');

const dormir = ms => new Promise(r => setTimeout(r, ms));

function jwt(clave, secreto) {
  const ahora = Math.floor(Date.now() / 1000);
  const b = x => Buffer.from(JSON.stringify(x)).toString('base64url');
  const cuerpo = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ iss: clave, jti: randomUUID(), iat: ahora, exp: ahora + 240 })}`;
  return `${cuerpo}.${createHmac('sha256', secreto).update(cuerpo).digest('base64url')}`;
}

async function firmar({
  version,
  zip,
  clave,
  secreto,
  api = 'https://addons.mozilla.org/api/v5/',
  cada = 5000,
  espera = 15 * 60000,
  log = console.log,
}) {
  const origen = new URL(api).origin;
  const pedir = async (ruta, opciones = {}) => {
    const url = new URL(ruta, `${api}addons/`);
    // La clave va solo a Mozilla
    const headers = {
      Accept: 'application/json',
      'User-Agent': 'n8n-cv-ats',
      ...opciones.headers,
      ...(url.origin === origen ? { Authorization: `JWT ${jwt(clave, secreto)}` } : {}),
    };
    return fetch(url, { ...opciones, headers, signal: AbortSignal.timeout(60000) });
  };
  const json = async (que, r) => {
    const t = await r.text();
    if (r.status === 401 || r.status === 403)
      throw new Error(`${que}: Mozilla rechazó las claves (${r.status}). Revisá AMO_JWT_ISSUER y AMO_JWT_SECRET. ${t.slice(0, 500)}`);
    if (!r.ok) throw new Error(`${que}: ${r.status} ${t.slice(0, 1500)}`);
    return JSON.parse(t);
  };
  const esperar = async (que, ruta, listo) => {
    const fin = Date.now() + espera;
    for (;;) {
      const x = listo(await json(que, await pedir(ruta)));
      if (x) return x;
      if (Date.now() > fin)
        throw new Error(`${que}: Mozilla todavía no contestó. Volvé a correr este trabajo más tarde: sigue desde donde quedó.`);
      await dormir(cada);
    }
  };

  const addon = `addon/${encodeURIComponent(ID_FIREFOX)}/`;
  const previa = await pedir(`${addon}versions/v${version}/`);
  let id;
  if (previa.status === 404) {
    log(`Subiendo la ${version} a Mozilla...`);
    const form = new FormData();
    form.set('channel', 'unlisted');
    form.set('upload', new File([zip], `cv-postulaciones-${version}.zip`));
    const { uuid } = await json('Subir la extensión', await pedir('upload/', { method: 'POST', body: form }));
    await esperar('Validación', `upload/${uuid}/`, x => {
      if (x.processed && !x.valid)
        throw new Error(`Mozilla encontró errores en la extensión: ${JSON.stringify(x.validation).slice(0, 3000)}`);
      return x.processed;
    });
    // PUT crea la extensión si es la primera vez y, si ya existe, le agrega la versión
    const r = await json(
      'Crear la versión',
      await pedir(addon, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: { upload: uuid } }),
      }),
    );
    id = r.version.id;
  } else {
    id = (await json('Buscar la versión', previa)).id;
    log(`Mozilla ya tenía la ${version}: sigo desde ahí`);
  }
  log('Esperando la firma...');
  const url = await esperar('Firma', `${addon}versions/${id}/`, x => {
    if (x.file.status === 'disabled')
      throw new Error(`Mozilla deshabilitó la versión ${version}. Mirá el motivo en addons.mozilla.org/developers`);
    return x.file.status === 'public' && x.file.url;
  });
  const r = await pedir(url);
  if (!r.ok) throw new Error(`Bajar el archivo firmado: ${r.status}`);
  const xpi = Buffer.from(await r.arrayBuffer());
  if (!xpi.includes('META-INF/mozilla.rsa')) throw new Error('El archivo que devolvió Mozilla no está firmado');
  return xpi;
}

module.exports = { firmar };
if (require.main === module) {
  (async () => {
    const { AMO_JWT_ISSUER: clave, AMO_JWT_SECRET: secreto, GITHUB_OUTPUT } = process.env;
    if (!clave || !secreto)
      return console.log(
        '::notice::Sin las claves de Mozilla no se firma la extensión de Firefox. Se cargan en Settings > Environments > mozilla.',
      );
    const { manifest, zip } = empaquetar();
    fs.writeFileSync(process.argv[2], await firmar({ version: manifest.version, zip, clave: clave.trim(), secreto: secreto.trim() }));
    if (GITHUB_OUTPUT) fs.appendFileSync(GITHUB_OUTPUT, 'firmada=si\n');
    console.log(`Firmada: ${process.argv[2]}`);
  })().catch(e => {
    console.error(`::error::${e.message}`);
    process.exit(1);
  });
}
