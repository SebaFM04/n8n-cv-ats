// Prueba que la extensión se actualice sola en Chrome o Edge: se cambia la carpeta por una versión más nueva con el panel abierto,
// como hace actualizar.ps1. No se tiene que cortar nada; al cerrar el panel, la extensión se recarga con lo nuevo.
// Uso: node actualizar_chromium.js chrome|edge
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch } = require('puppeteer-core');
const { levantar } = require('./servidor.js');

const cual = process.argv[2] || 'chrome';
const win = process.platform === 'win32';
const EXE =
  process.env.CV_NAVEGADOR ||
  {
    chrome: win ? path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe') : '/usr/bin/google-chrome',
    edge: win ? path.join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe') : '/usr/bin/microsoft-edge',
  }[cual];
let fallas = 0;
const ver = (nombre, ok, detalle = '') => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} [${cual}] ${nombre}${ok ? '' : `  ${String(detalle).slice(0, 300)}`}`);
  if (!ok) fallas++;
};
const dormir = ms => new Promise(r => setTimeout(r, ms));
// Al recargarse la extensión, una consulta al panel o al proceso viejo puede no contestar nunca: cada intento tiene un tope
const conTope = (p, ms = 3000) => {
  let t;
  return Promise.race([
    p,
    new Promise((_, mal) => {
      t = setTimeout(() => mal(new Error('no contestó')), ms);
    }),
  ]).finally(() => clearTimeout(t));
};
async function hasta(f, ms = 10000) {
  const fin = Date.now() + ms;
  let v;
  do {
    try {
      v = await conTope(f());
    } catch {
      v = null;
    }
    if (v) return v;
    await dormir(150);
  } while (Date.now() < fin);
  return v;
}

setTimeout(() => {
  console.log(`FALLA [${cual}] se trabó y no terminó`);
  process.exit(1);
}, 100000).unref();

(async () => {
  const s = await levantar();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-act-'));
  const dir = path.join(tmp, 'extension');
  fs.cpSync(path.join(__dirname, '..', '..', 'extension'), dir, { recursive: true });
  const cambiar = (f, a, b) => {
    const p = path.join(dir, f);
    const t = fs.readFileSync(p, 'utf8');
    if (!t.includes(a)) throw new Error(`${f}: falta ${a}`);
    fs.writeFileSync(p, t.replaceAll(a, b));
  };
  for (const f of ['manifest.json', 'panel.html']) cambiar(f, 'http://localhost:5678', s.url);
  const { version } = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const poner = v =>
    cambiar('manifest.json', /"version": "[^"]+"/.exec(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))[0], `"version": "${v}"`);
  const opciones = {
    executablePath: EXE,
    headless: true,
    pipe: true,
    enableExtensions: true,
    userDataDir: path.join(tmp, 'perfil'),
    args: process.platform === 'linux' ? ['--no-sandbox'] : [],
  };
  let b = await launch(opciones);
  try {
    // Como lo hace una persona: con el modo de desarrollador activado. Sin eso, Chrome apaga la extensión al recargarla
    const ajustes = await b.newPage();
    await ajustes.goto('chrome://extensions');
    await ajustes.evaluate(() => chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }));
    await b.installExtension(dir);
    await dormir(500);
    const oferta = (await b.pages())[0];
    await oferta.goto(`${s.url}/oferta?id=1`);
    const ext = async () => [...(await b.extensions()).values()][0];
    const panel = async () => {
      const t = b.targets().find(x => /^chrome-extension:.*\/panel\.html/.test(x.url()));
      return t && t.asPage();
    };
    const abrir = async () => {
      await oferta.bringToFront();
      await oferta.triggerExtensionAction(await ext());
      return hasta(panel);
    };
    const enUso = async () => (await abrir()).evaluate(() => chrome.runtime.getManifest().version);
    const puesto = async () =>
      (await panel())
        .frames()
        .find(f => /webhook/.test(f.url()))
        .evaluate(() => document.getElementById('puesto').value);
    const cerrar = async () => {
      const p = await panel();
      await p.evaluate(() => {
        setTimeout(() => window.close(), 50);
      });
      await hasta(async () => !(await panel()));
    };

    ver(
      'arranca con la versión actual',
      (await enUso()) === version && (await hasta(async () => (await puesto()) === 'Desarrollador .NET Jr')),
    );
    poner('9.0.0');
    cambiar('_locales/es/messages.json', 'Usar este texto para mi CV', 'Texto nuevo');
    fs.appendFileSync(path.join(dir, 'fondo.js'), '\nglobalThis.esLaNueva = true;\n');
    await dormir(2500);
    ver('con el panel abierto no se corta', !!(await panel()) && (await puesto()) === 'Desarrollador .NET Jr');
    await cerrar();
    await dormir(2500);
    ver('al cerrar el panel queda la nueva', (await enUso()) === '9.0.0', await enUso().catch(e => e.message));
    ver('el ícono sigue leyendo la oferta', await hasta(async () => (await puesto()) === 'Desarrollador .NET Jr'));
    // Por un momento pueden figurar el proceso viejo y el nuevo: se usa el que contesta con el código nuevo
    const sw = await hasta(async () => {
      for (const t of b.targets().filter(x => x.type() === 'service_worker')) {
        const w = await conTope(t.worker(), 1000).catch(() => null);
        if (
          w &&
          (await conTope(
            w.evaluate(() => globalThis.esLaNueva === true),
            1000,
          ).catch(() => false))
        )
          return w;
      }
    });
    ver('corre el código nuevo', !!sw);
    ver(
      'el menú del botón derecho queda una sola vez',
      await sw.evaluate(
        () => new Promise(r => chrome.contextMenus.update('usar-texto', { title: 'x' }, () => r(!chrome.runtime.lastError))),
      ),
    );

    // Misma versión o una más vieja: no se recarga (si no, quedaría recargándose sin parar)
    for (const v of ['9.0.0', '8.9.9']) {
      poner(v);
      await sw.evaluate(() => {
        globalThis.marca = 1;
      });
      await cerrar();
      await dormir(2000);
      await abrir();
      ver(`con la ${v} en el disco no se recarga`, await sw.evaluate(() => globalThis.marca === 1).catch(() => false));
    }

    // Con el navegador cerrado
    poner('9.1.0');
    await b.close();
    b = await launch(opciones);
    await dormir(1500);
    const lista = await b.newPage();
    await lista.goto('chrome://extensions');
    const e = await lista.evaluate(async () =>
      (await chrome.developerPrivate.getExtensionsInfo({ includeDisabled: true })).map(x => `${x.version} ${x.state}`).join(),
    );
    ver('al abrir el navegador toma la del disco', e === '9.1.0 ENABLED', e || 'sin extensión en el perfil');
  } catch (e) {
    ver('la prueba terminó', false, e.stack);
  }
  await b.close().catch(() => {});
  await s.cerrar();
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* el navegador puede tardar en soltar la carpeta */
  }
  console.log(fallas ? `[${cual}] ${fallas} falla(s)` : `[${cual}] Todo OK`);
  process.exit(fallas ? 1 : 0);
})();
