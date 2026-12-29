// Prueba la actualización automática en Firefox de verdad: instala la extensión, publica una versión más nueva en un servidor local y
// corre la misma búsqueda que Firefox hace sola una vez por día. Usa Firefox Nightly, que deja instalar sin la firma de Mozilla
// (Selenium lo baja a su carpeta de caché). Uso: node actualizar_firefox.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { createHash } = require('crypto');
const { Builder, By } = require('selenium-webdriver');
const fx = require('selenium-webdriver/firefox');
const { levantar } = require('./servidor.js');
const { empaquetar, updatesJson, ID_FIREFOX, SITIO } = require('../../scripts/empaquetar_extension.js');

let fallas = 0;
const ver = (nombre, ok, detalle = '') => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} [firefox] ${nombre}${ok ? '' : `  ${String(detalle).slice(0, 400)}`}`);
  if (!ok) fallas++;
};
const dormir = ms => new Promise(r => setTimeout(r, ms));
async function hasta(f, ms = 15000) {
  const fin = Date.now() + ms;
  let v;
  do {
    try {
      v = await f();
    } catch {
      v = null;
    }
    if (v) return v;
    await dormir(200);
  } while (Date.now() < fin);
  return v;
}

(async () => {
  const s = await levantar();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-actff-'));
  const dir = path.join(tmp, 'extension');
  fs.cpSync(path.join(__dirname, '..', '..', 'extension'), dir, { recursive: true });
  for (const f of ['manifest.json', 'panel.html'])
    fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(dir, f), 'utf8').replaceAll('http://localhost:5678', s.url));

  // Hace de GitHub Pages, con el mismo updates.json que arma la publicación
  const publicado = {};
  const pedidos = [];
  const sitio = http.createServer((q, r) => {
    pedidos.push(q.url);
    const f = publicado[q.url.split('?')[0].slice(1)];
    r.writeHead(f ? 200 : 404);
    r.end(f);
  });
  await new Promise(ok => sitio.listen(0, '127.0.0.1', ok));
  const base = `http://localhost:${sitio.address().port}/`;
  const armar = version =>
    empaquetar(dir, m => {
      m.version = version;
      m.browser_specific_settings.gecko.update_url = m.browser_specific_settings.gecko.update_url.replace(SITIO, base);
      return m;
    }).zip;
  const publicar = (version, hash) => {
    const xpi = armar(version);
    publicado[`cv-${version}.xpi`] = xpi;
    publicado['updates.json'] = JSON.stringify(
      updatesJson([{ version, archivo: `cv-${version}.xpi`, sha256: hash || createHash('sha256').update(xpi).digest('hex') }], base),
    );
  };
  publicado['updates.json'] = JSON.stringify(updatesJson([], base));

  const o = new fx.Options()
    .addArguments('-headless')
    .setPreference('xpinstall.signatures.required', false)
    .setPreference('extensions.checkUpdateSecurity', false)
    .setPreference('extensions.update.enabled', true)
    .setPreference('extensions.update.autoUpdateDefault', true)
    .setPreference('extensions.install.requireBuiltInCerts', false)
    .setPreference('extensions.update.requireBuiltInCerts', false);
  o.setBrowserVersion('nightly');
  const d = await new Builder()
    .forBrowser('firefox')
    .setFirefoxOptions(o)
    .setFirefoxService(new fx.ServiceBuilder().addArguments('--allow-system-access'))
    .build();
  const interno = async (js, ...a) => {
    await d.setContext('chrome');
    try {
      return await d.executeAsyncScript(
        `const fin = arguments[arguments.length - 1]; (async () => { ${js} })().then(fin, e => fin('ERROR ' + e));`,
        ...a,
      );
    } finally {
      await d.setContext('content');
    }
  };
  const instalada = () =>
    interno('const a = await AddonManager.getAddonByID(arguments[0]); return a && a.isActive ? a.version : null;', ID_FIREFOX);
  // La búsqueda diaria de Firefox, sin esperar al día siguiente
  const buscar = () =>
    interno(
      "const { AddonManagerPrivate } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs'); await AddonManagerPrivate.backgroundUpdateCheck(); return true;",
    );
  try {
    await d.manage().setTimeouts({ script: 30000 });
    const caps = await d.getCapabilities();
    console.log(`      Firefox ${caps.get('browserVersion')}`);
    const inicial = path.join(tmp, 'inicial.xpi');
    fs.writeFileSync(inicial, armar('1.0.1'));
    await d.installAddon(inicial, false);
    ver(
      'se instala para siempre, no temporal',
      (await instalada()) === '1.0.1' &&
        (await interno('return !(await AddonManager.getAddonByID(arguments[0])).temporarilyInstalled', ID_FIREFOX)),
      await instalada(),
    );

    await buscar();
    ver(
      'sin versiones nuevas no cambia',
      pedidos.some(p => p.startsWith('/updates.json')) && (await instalada()) === '1.0.1',
      pedidos.join(),
    );
    publicar('1.0.2', '0'.repeat(64));
    await buscar();
    await dormir(3000);
    ver(
      'si el archivo no coincide con el hash, lo rechaza',
      pedidos.some(p => p.startsWith('/cv-1.0.2.xpi')) && (await instalada()) === '1.0.1',
      `${await instalada()} ${pedidos.join()}`,
    );
    publicar('1.0.3');
    await buscar();
    ver(
      'con una versión nueva se actualiza sola',
      await hasta(async () => (await instalada()) === '1.0.3'),
      `${await instalada()} ${pedidos.join()}`,
    );

    await d.get(`${s.url}/oferta?id=1`);
    const oferta = await d.getWindowHandle();
    const icono = () =>
      interno(
        `const { ExtensionParent } = ChromeUtils.importESModule('resource://gre/modules/ExtensionParent.sys.mjs');
      ExtensionParent.apiManager.global.browserActionFor(WebExtensionPolicy.getByID(arguments[0]).extension).triggerAction(window); return true;`,
        ID_FIREFOX,
      );
    await icono();
    const host = await interno('return WebExtensionPolicy.getByID(arguments[0]).mozExtensionHostname', ID_FIREFOX);
    await d.switchTo().newWindow('tab');
    await d.get(`moz-extension://${host}/panel.html`);
    await d.switchTo().frame(await d.findElement(By.id('pagina')));
    ver(
      'la actualizada lee la oferta y la muestra',
      await hasta(() => d.executeScript("return document.getElementById('puesto').value === 'Desarrollador .NET Jr'")),
    );
    await d.switchTo().window(oferta);
  } catch (e) {
    ver('la prueba terminó', false, e.stack);
  }
  await d.quit().catch(() => {});
  sitio.closeAllConnections();
  sitio.close();
  await s.cerrar();
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* el navegador puede tardar en soltar la carpeta */
  }
  console.log(fallas ? `[firefox] ${fallas} falla(s)` : '[firefox] Todo OK');
  process.exit(fallas ? 1 : 0);
})();
