// Prueba "Abrir el programa" en un navegador real: sin registrar, registrado, con doble clic y ya abierto. En vez de n8n abre el servidor
// simulado, desde una copia de scripts\navegador. Solo en Windows. Usa el puerto 5678 (cerrá n8n antes) y cambia el registro de la
// extensión de este usuario mientras corre; al final lo deja como estaba.
// Uso: node abrir_programa.js chrome|edge|firefox
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { empaquetar } = require('../../scripts/empaquetar_extension.js');

const RAIZ = path.join(__dirname, '..', '..');
const cual = process.argv[2] || 'chrome';
let fallas = 0;
const ver = (nombre, ok, detalle = '') => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} [${cual}] ${nombre}${ok ? '' : `  ${String(detalle).slice(0, 400)}`}`);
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
    await dormir(150);
  } while (Date.now() < fin);
  return v;
}
const escucha = () =>
  new Promise(r => {
    const c = net
      .connect(5678, '127.0.0.1', () => {
        c.destroy();
        r(true);
      })
      .on('error', () => r(false));
  });

const CLAVES = ['Google\\Chrome', 'Mozilla', 'Microsoft\\Edge', 'BraveSoftware\\Brave-Browser', 'Chromium'].map(
  x => `HKCU\\Software\\${x}\\NativeMessagingHosts\\com.cv_postulaciones.programa`,
);
const reg = (...a) => spawnSync('reg.exe', a, { encoding: 'utf8' });
const valor = k => (/REG_SZ\s+(.+?)\r?\n/.exec(reg('query', k, '/ve').stdout) || [])[1];

async function chromium(dir, tmp) {
  const { launch } = require('puppeteer-core');
  const exe =
    process.env.CV_NAVEGADOR ||
    (cual === 'edge'
      ? path.join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe')
      : path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'));
  const b = await launch({
    executablePath: exe,
    headless: true,
    pipe: true,
    enableExtensions: true,
    userDataDir: path.join(tmp, 'perfil'),
  });
  const id = await b.installExtension(dir);
  const p = await b.newPage();
  await p.goto(`chrome-extension://${typeof id === 'string' ? id : id.id}/panel.html`);
  return { panel: js => p.evaluate(js), cerrar: () => b.close() };
}
async function firefox(dir, tmp) {
  const { Builder } = require('selenium-webdriver');
  const fx = require('selenium-webdriver/firefox');
  // El permiso se acepta solo: Selenium no puede tocar el cartel de Firefox
  const o = new fx.Options().addArguments('-headless').setPreference('extensions.webextOptionalPermissionPrompts', false);
  const d = await new Builder()
    .forBrowser('firefox')
    .setFirefoxOptions(o)
    .setFirefoxService(new fx.ServiceBuilder().addArguments('--allow-system-access'))
    .build();
  const xpi = path.join(tmp, 'e.xpi');
  fs.writeFileSync(xpi, empaquetar(dir).zip);
  const id = await d.installAddon(xpi, true);
  await d.setContext('chrome');
  const host = await d.executeScript('return WebExtensionPolicy.getByID(arguments[0]).mozExtensionHostname', id);
  await d.setContext('content');
  await d.get(`moz-extension://${host}/panel.html`);
  // Un clic de verdad: el permiso solo se puede pedir así
  return { panel: js => d.executeScript(`return (${js})()`), clic: b => d.findElement({ id: b }).click(), cerrar: () => d.quit() };
}

(async () => {
  if (process.platform !== 'win32') {
    console.log('Solo se puede probar en Windows');
    process.exit(0);
  }
  if (await escucha()) {
    console.log('El puerto 5678 está ocupado: cerrá n8n y volvé a probar');
    process.exit(1);
  }
  const antes = CLAVES.map(k => [k, valor(k)]);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv abrir ')); // con un espacio, como puede tener la carpeta de cualquiera
  const programa = path.join(tmp, 'programa');
  const pids = path.join(programa, 'pids.txt');
  fs.cpSync(path.join(RAIZ, 'scripts', 'navegador'), path.join(programa, 'scripts', 'navegador'), { recursive: true });
  for (const f of ['textos.js', 'textos_node.js']) fs.copyFileSync(path.join(RAIZ, 'scripts', f), path.join(programa, 'scripts', f));
  fs.cpSync(path.join(RAIZ, 'idiomas'), path.join(programa, 'idiomas'), { recursive: true });
  fs.writeFileSync(
    path.join(programa, 'falso.js'),
    `const fs = require('fs'); fs.appendFileSync(${JSON.stringify(pids)}, process.ppid + ' ' + (process.env.CV_SIN_PAGINA || '') + '\\n');
    setTimeout(() => require(${JSON.stringify(path.join(__dirname, 'servidor.js'))}).levantar({ puerto: 5678 }), 4000); setTimeout(() => process.exit(), 90000);`,
  );
  // El iniciar_n8n.bat de verdad; solo cambia lo que arranca
  const bat = fs.readFileSync(path.join(RAIZ, 'iniciar_n8n.bat'), 'utf8');
  if (bat.split('call n8n start').length !== 2) throw new Error('iniciar_n8n.bat ya no dice "call n8n start"');
  fs.writeFileSync(path.join(programa, 'iniciar_n8n.bat'), bat.replace('call n8n start', 'node "%PROJ%\\falso.js"'));
  fs.copyFileSync(path.join(RAIZ, 'actualizar.ps1'), path.join(programa, 'actualizar.ps1'));
  for (const f of ['no_actualizar.txt', 'workflow_cv_ats.json']) fs.writeFileSync(path.join(programa, f), '');
  // Chromium no deja aceptar el permiso sin una persona: acá va como permiso fijo. El cartel se prueba a mano
  const ext = path.join(tmp, 'extension');
  fs.cpSync(path.join(RAIZ, 'extension'), ext, { recursive: true });
  if (cual !== 'firefox') {
    const f = path.join(ext, 'manifest.json');
    const m = JSON.parse(fs.readFileSync(f, 'utf8'));
    m.permissions.push(...m.optional_permissions);
    delete m.optional_permissions;
    fs.writeFileSync(f, JSON.stringify(m));
  }
  const abiertos = () =>
    fs.existsSync(pids)
      ? fs
          .readFileSync(pids, 'utf8')
          .trim()
          .split('\n')
          .map(l => l.trim().split(' '))
      : [];
  let nav;
  try {
    for (const k of CLAVES) reg('delete', k, '/f');
    nav = await (cual === 'firefox' ? firefox : chromium)(ext, tmp);
    const estado = () =>
      nav.panel(() => ({
        texto: document.getElementById('mensaje').hidden ? '' : document.getElementById('texto').textContent,
        botones: ['abrir', 'carpeta', 'reintentar', 'instalar'].filter(b => !document.getElementById(b).hidden).join(),
      }));
    const clic = b => (nav.clic ? nav.clic(b) : nav.panel(new Function(`document.getElementById('${b}').click()`)));
    const dice = (re, ms) => hasta(async () => re.test((await estado()).texto), ms);
    ver(
      'apagado: ofrece abrirlo o ver cómo se instala',
      (await dice(/no está abierto/)) && (await estado()).botones === 'abrir,reintentar,instalar',
      JSON.stringify(await estado()),
    );
    await clic('abrir');
    ver(
      'sin registrar: pide la carpeta y muestra de dónde bajarlo',
      (await dice(/No encontré el programa/)) && (await estado()).botones === 'carpeta,reintentar,instalar',
      JSON.stringify(await estado()),
    );

    // Indicar la carpeta: sin el enlace, para no bajar nada. conectar.bat recibe la carpeta en vez de preguntarla
    await nav.panel(() => {
      document.getElementById('carpeta').removeAttribute('href');
    });
    await clic('carpeta');
    ver(
      'indicar la carpeta: explica qué hacer',
      (await dice(/Abrí conectar\.bat/)) && (await estado()).botones === 'carpeta,reintentar',
      JSON.stringify(await estado()),
    );
    const c = spawnSync(`"${path.join(programa, 'scripts', 'navegador', 'conectar.bat')}" "${programa}"`, {
      shell: true,
      input: '',
      encoding: 'utf8',
    });
    ver(
      'conectar.bat registra y abre el programa',
      c.status === 0 &&
        valor(CLAVES[0]) === path.join(programa, 'scripts', 'navegador', 'chromium.json') &&
        (await hasta(() => abiertos().length === 1)),
      c.stdout + c.stderr,
    );
    ver('y el panel se conecta solo', await dice(/Abrí una oferta y tocá el ícono/, 25000), JSON.stringify(await estado()));
    for (const [pid] of abiertos()) spawnSync('taskkill.exe', ['/PID', pid, '/T', '/F']);
    fs.rmSync(pids);
    await hasta(async () => !(await escucha()));
    await dormir(1000);

    spawnSync('cmd.exe', ['/c', path.join(programa, 'scripts', 'navegador', 'registrar.bat')]);
    ver(
      'queda registrado',
      valor(CLAVES[0]) === path.join(programa, 'scripts', 'navegador', 'chromium.json') && /firefox\.json$/.test(valor(CLAVES[1])),
      valor(CLAVES[0]),
    );
    await nav.panel(() => {
      setTimeout(() => location.reload(), 50);
    });
    await dormir(500);
    await dice(/no está abierto/);
    await clic('abrir');
    ver('instalado: avisa que lo está abriendo', await dice(/Puede tardar un minuto/), JSON.stringify(await estado()));
    ver(
      'se abre el programa, sin abrir otra pestaña',
      await hasta(() => abiertos().length === 1 && abiertos()[0][1] === '1'),
      JSON.stringify(abiertos()),
    );
    // Otro pedido mientras arranca
    await nav.panel(() => {
      (globalThis.browser || chrome).runtime.sendNativeMessage('com.cv_postulaciones.programa', { accion: 'abrir' });
    });
    ver('el panel se conecta solo cuando está listo', await dice(/Abrí una oferta y tocá el ícono/, 25000), JSON.stringify(await estado()));
    ver('un segundo pedido no abre otro', abiertos().length === 1, JSON.stringify(abiertos()));
    await nav.cerrar();
    nav = null;
    await dormir(2500);
    ver('al cerrar el navegador, el programa sigue abierto', await escucha());
  } catch (e) {
    ver('la prueba terminó', false, e.stack);
  }
  if (nav) await nav.cerrar().catch(() => {});
  for (const [pid] of abiertos()) spawnSync('taskkill.exe', ['/PID', pid, '/T', '/F']);
  for (const [k, v] of antes) {
    if (v) reg('add', k, '/ve', '/t', 'REG_SZ', '/d', v, '/f');
    else reg('delete', k, '/f');
  }
  await dormir(800);
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* el navegador puede tardar en soltar la carpeta */
  }
  console.log(fallas ? `[${cual}] ${fallas} falla(s)` : `[${cual}] Todo OK`);
  process.exit(fallas ? 1 : 0);
})();
