// Prueba la extensión cargada en un navegador real sin ventana: tocar el ícono, revisar la oferta, adaptar y bajar el PDF.
// Uso: cd pruebas/navegadores && npm install && node probar.js chrome|edge|firefox
//   CV_IDIOMA=en hace el mismo recorrido con la página en inglés.
//   CV_N8N=http://localhost:5690 usa un n8n de prueba (con el Claude simulado) en vez del servidor de esta carpeta.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { levantar } = require('./servidor.js');
const { empaquetar } = require('../../scripts/empaquetar_extension.js');
const { textosDe, catalogos } = require('../../scripts/textos_node.js');
const { locales } = require('../../scripts/idiomas.js');

const RAIZ = path.join(__dirname, '..', '..');
const cual = process.argv[2] || 'chrome';
const idioma = process.env.CV_IDIOMA === 'en' ? 'en' : 'es';
const T = textosDe(idioma);
let fallas = 0;
const ver = (nombre, ok, detalle = '') => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} [${cual}] ${nombre}${ok ? '' : `  ${String(detalle).slice(0, 300)}`}`);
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-nav-'));
const bajadas = path.join(tmp, 'bajadas');
fs.mkdirSync(bajadas);
// Copia de la extensión que apunta al servidor de prueba en vez de al puerto 5678
function copiaCon(url) {
  const dir = path.join(tmp, 'extension');
  fs.cpSync(path.join(RAIZ, 'extension'), dir, { recursive: true });
  // Un idioma aportado y a medio traducir: el navegador tiene que aceptar la extensión igual
  const todos = locales({ ...catalogos(), 'pt-BR': { _idioma: 'Português', 'extension.menu': 'Usar este texto' } });
  for (const c of Object.keys(todos)) {
    fs.mkdirSync(path.join(dir, '_locales', c), { recursive: true });
    fs.writeFileSync(path.join(dir, '_locales', c, 'messages.json'), todos[c]);
  }
  for (const f of ['manifest.json', 'panel.html'])
    fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(dir, f), 'utf8').replaceAll('http://localhost:5678', url));
  return dir;
}

// Cada navegador expone lo mismo: abrir(url) la oferta, icono(), panel(js) y marco(js) para mirar el panel y la página que muestra
async function chromium() {
  const { launch } = require('puppeteer-core');
  const exe =
    process.env.CV_NAVEGADOR ||
    (process.platform === 'win32'
      ? cual === 'edge'
        ? path.join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe')
        : path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe')
      : cual === 'edge'
        ? '/usr/bin/microsoft-edge'
        : '/usr/bin/google-chrome');
  const b = await launch({
    executablePath: exe,
    headless: true,
    pipe: true,
    enableExtensions: true,
    userDataDir: path.join(tmp, 'perfil'),
    args: process.platform === 'linux' ? ['--no-sandbox'] : [],
    downloadBehavior: { policy: 'allow', downloadPath: bajadas },
  });
  let ext;
  let oferta;
  let vistaPanel;
  const elPanel = async () => {
    if (vistaPanel && !vistaPanel.isClosed()) return vistaPanel;
    const t = b.targets().find(x => /^chrome-extension:.*\/panel\.html/.test(x.url()));
    vistaPanel = t && (await t.asPage());
    return vistaPanel;
  };
  return {
    instalar: async dir => {
      ext = await b.installExtension(dir);
      if (typeof ext === 'string') ext = (await b.extensions()).get(ext);
      await dormir(500);
    },
    abrir: async url => {
      oferta = oferta || (await b.pages())[0];
      await oferta.goto(url);
      await oferta.bringToFront();
    },
    icono: () => oferta.triggerExtensionAction(ext),
    enOferta: js => oferta.evaluate(js),
    panel: async js => (await elPanel()).evaluate(js),
    marco: async js => {
      const p = await elPanel();
      const f = p.frames().find(x => x !== p.mainFrame() && /webhook/.test(x.url()));
      return f.evaluate(js);
    },
    // Un clic de verdad: sin eso el navegador no deja abrir pestañas. Devuelve lo que diga js en la pestaña nueva, y la cierra
    clicPestana: async (id, js) => {
      const p = await elPanel();
      const f = p.frames().find(x => x !== p.mainFrame() && /webhook/.test(x.url()));
      const nueva = b.waitForTarget(t => t.type() === 'page' && /^http.*\/webhook\/cv$/.test(t.url()), { timeout: 10000 });
      await (await f.$(`#${id}`)).click();
      const t = await (await nueva).page();
      await t.waitForFunction(() => document.getElementById('titulo') && document.getElementById('titulo').textContent);
      const r = await t.evaluate(js);
      await t.close();
      return r;
    },
    marcoAjeno: js =>
      oferta
        .frames()
        .find(x => /webhook/.test(x.url()))
        .evaluate(js),
    esPanelLateral: async () => !(await b.pages()).some(p => /panel\.html/.test(p.url()) && p === oferta),
    cerrar: () => b.close(),
  };
}
async function firefox() {
  const { Builder, By } = require('selenium-webdriver');
  const fx = require('selenium-webdriver/firefox');
  const o = new fx.Options()
    .addArguments('-headless')
    .setPreference('browser.download.folderList', 2)
    .setPreference('browser.download.dir', bajadas)
    .setPreference('browser.helperApps.neverAsk.saveToDisk', 'application/pdf')
    .setPreference('browser.download.open_pdf_attachments_inline', false);
  const d = await new Builder()
    .forBrowser('firefox')
    .setFirefoxOptions(o)
    .setFirefoxService(new fx.ServiceBuilder().addArguments('--allow-system-access'))
    .build();
  let id;
  let host;
  let vOferta;
  let vPanel;
  const chrome = async (js, ...a) => {
    await d.setContext('chrome');
    try {
      return await d.executeScript(js, ...a);
    } finally {
      await d.setContext('content');
    }
  };
  const ev = js => d.executeScript(`return (${js})()`);
  // Selenium no entra a la barra lateral: el mismo panel se abre además en una pestaña, que recibe las mismas lecturas
  const enPanel = async () => {
    if (!vPanel) {
      await d.switchTo().newWindow('tab');
      vPanel = await d.getWindowHandle();
      await d.get(`moz-extension://${host}/panel.html`);
    }
    await d.switchTo().window(vPanel);
    await d.switchTo().defaultContent();
  };
  return {
    instalar: async dir => {
      const xpi = path.join(tmp, 'e.xpi');
      fs.writeFileSync(xpi, empaquetar(dir).zip);
      id = await d.installAddon(xpi, true);
      host = await chrome('return WebExtensionPolicy.getByID(arguments[0]).mozExtensionHostname', id);
      vOferta = await d.getWindowHandle();
      await enPanel();
    },
    abrir: async url => {
      await d.switchTo().window(vOferta);
      await d.get(url);
    },
    icono: async () => {
      await d.switchTo().window(vOferta);
      await chrome(
        `const { ExtensionParent } = ChromeUtils.importESModule('resource://gre/modules/ExtensionParent.sys.mjs');
      ExtensionParent.apiManager.global.browserActionFor(WebExtensionPolicy.getByID(arguments[0]).extension).triggerAction(window);`,
        id,
      );
      await dormir(300);
    },
    enOferta: async js => {
      await d.switchTo().window(vOferta);
      await d.switchTo().defaultContent();
      return ev(js);
    },
    panel: async js => {
      await enPanel();
      return ev(js);
    },
    marco: async js => {
      await enPanel();
      await d.switchTo().frame(await d.findElement(By.id('pagina')));
      return ev(js);
    },
    clicPestana: async (idBoton, js) => {
      await enPanel();
      const antes = await d.getAllWindowHandles();
      await d.switchTo().frame(await d.findElement(By.id('pagina')));
      await d.findElement(By.id(idBoton)).click();
      const nueva = await hasta(async () => (await d.getAllWindowHandles()).find(x => !antes.includes(x)), 10000);
      await d.switchTo().window(nueva);
      await hasta(() => ev(() => document.getElementById('titulo').textContent));
      const r = await ev(js);
      await d.close();
      await d.switchTo().window(vOferta);
      return r;
    },
    marcoAjeno: async js => {
      await d.switchTo().window(vOferta);
      await d.switchTo().defaultContent();
      await d.switchTo().frame(await d.findElement(By.id('f')));
      return ev(js);
    },
    esPanelLateral: () => chrome('return window.SidebarController.isOpen && /sidebar-action/.test(window.SidebarController.currentID)'),
    cerrar: () => d.quit(),
  };
}

(async () => {
  let s = await levantar({ idioma });
  const n8n = process.env.CV_N8N;
  const nav = await (cual === 'firefox' ? firefox() : chromium());
  try {
    await nav.instalar(copiaCon(n8n || s.url));
    const mensaje = () => nav.panel(() => (document.getElementById('mensaje').hidden ? '' : document.getElementById('texto').textContent));
    const valor = campo => nav.marco(new Function(`return document.getElementById('${campo}').value`));

    await nav.abrir(`${s.url}/oferta?id=1&utm_source=x`);
    await nav.icono();
    ver(
      'el ícono abre el panel y carga la oferta',
      await hasta(async () => (await valor('puesto')) === 'Desarrollador .NET Jr'),
      await mensaje().catch(e => e.message),
    );
    ver(
      'empresa, texto y URL limpia',
      (await valor('empresa')) === 'Acme SA' && /SQL Server/.test(await valor('aviso')) && (await valor('url')) === `${s.url}/oferta?id=1`,
      await valor('url'),
    );
    const enPanel = clave => nav.panel(new Function(`return document.body.textContent.includes(${JSON.stringify(clave)})`));
    ver('el panel usa el idioma de la página', await hasta(() => enPanel(T('extension.abrir'))));
    ver('es un panel lateral', await nav.esPanelLateral());
    ver(
      'detecta el ATS sin usar Claude',
      await hasta(() => nav.marco(() => /Lever/.test(document.getElementById('panel-ats').textContent))),
      await nav.marco(() => document.getElementById('panel-avisos').textContent),
    );
    ver(
      'se ve en una columna, sin el menú y sin barra horizontal',
      await nav.marco(
        () => getComputedStyle(document.querySelector('.menu')).display === 'none' && document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    ver(
      'todavía no adaptó nada: falta tu clic',
      !s.pedidos.some(p => p.modo === 'adaptar') &&
        (await nav.marco(() => document.querySelector('.salida[data-modo=adaptar] .resultado').hidden)),
    );
    ver(
      'la clave no llega a la extensión',
      await nav.panel(() => !/clave-de-prueba|[0-9a-f]{32}/.test(document.documentElement.outerHTML)),
    );

    await nav.marco(() => {
      document.querySelector('input[name=motor][value=api]').checked = true;
      document.getElementById('enviar').click();
    });
    await nav.abrir(`${s.url}/otra`);
    await nav.icono();
    ver(
      'otra oferta mientras adapta: espera',
      (await hasta(
        () => nav.marco(() => /cuando termine|when this one is done/i.test((document.getElementById('panel-espera') || {}).textContent)),
        1400,
      )) && (await valor('puesto')) === 'Desarrollador .NET Jr',
      await valor('puesto'),
    );
    const listo = () =>
      nav.marco(() => {
        const r = document.querySelector('.salida[data-modo=adaptar] .resultado');
        return !r.hidden && /Qué cambió|What changed/i.test(r.textContent) && [...r.querySelectorAll('a')].some(a => /\.pdf/.test(a.href));
      });
    ver(
      'muestra el control, qué cambió y las descargas',
      await hasta(listo, 60000),
      await nav.marco(() => document.querySelector('.salida[data-modo=adaptar]').textContent),
    );
    if (!n8n) {
      const p = s.pedidos.find(x => x.modo === 'adaptar');
      ver(
        'manda el texto y las señales, no la página',
        p.desde === 'extension' && /lever/.test(p.senales) && !/<h1|<script/.test(JSON.stringify(p)),
        JSON.stringify(p),
      );
    }
    await nav.marco(() =>
      [...document.querySelectorAll('.salida[data-modo=adaptar] .resultado a')]
        .find(a => /\.pdf/.test(a.href) && !/ver=1/.test(a.href))
        .click(),
    );
    ver(
      'baja el PDF',
      await hasta(() => fs.readdirSync(bajadas).some(f => /\.pdf$/.test(f) && fs.statSync(path.join(bajadas, f)).size > 0)),
      fs.readdirSync(bajadas).join(),
    );
    await nav.marco(() => document.querySelector('#panel-espera button').click());
    ver(
      'carga la oferta que esperaba',
      (await hasta(async () => (await valor('puesto')) === 'Analista Java')) &&
        (await nav.marco(() => document.querySelector('.salida[data-modo=adaptar] .resultado').hidden)),
    );
    await nav.marco(() => {
      irA('postulaciones');
    });
    ver(
      'desde otra sección se puede volver',
      await nav.marco(() => {
        const b = document.getElementById('panel-volver');
        const se = !b.hidden;
        b.click();
        return se && !document.getElementById('form').hidden && b.hidden;
      }),
    );

    const pestana = await nav.clicPestana('panel-pestana', () => ({
      menu: getComputedStyle(document.querySelector('.menu')).display !== 'none',
      boton: getComputedStyle(document.getElementById('panel-pestana')).display,
      secciones: document.querySelectorAll('.menu button, .menu a').length,
    }));
    ver(
      '"Abrir en una pestaña" muestra la página completa, con el menú y sin ese botón',
      pestana.menu && pestana.boton === 'none' && pestana.secciones > 5,
      JSON.stringify(pestana),
    );
    ver('y el panel queda como estaba', (await valor('puesto')) === 'Analista Java', await valor('puesto'));

    await nav.abrir(`${s.url}/lista`);
    await nav.icono();
    ver(
      'en una lista pide seleccionar y no cambia la oferta',
      (await hasta(async () => (await mensaje()).startsWith(T('extension.dudosa').split('\n')[0]))) &&
        (await valor('puesto')) === 'Analista Java',
      await mensaje(),
    );
    await nav.enOferta(() => {
      document.body.insertAdjacentHTML('beforeend', `<p id="x">${'Texto elegido de la oferta. '.repeat(6)}</p>`);
      getSelection().selectAllChildren(document.getElementById('x'));
    });
    await nav.icono();
    ver(
      'con el texto seleccionado, usa ese texto',
      (await hasta(async () => /^Texto elegido/.test(await valor('aviso')))) && !(await mensaje()),
      await valor('aviso'),
    );

    // Cambiar el idioma en la página cambia el panel en el momento, sin perder la oferta
    if (!n8n) {
      const otro = idioma === 'es' ? 'en' : 'es';
      const elegir = c =>
        nav.marco(
          new Function(
            `const s = document.getElementById('idioma-pagina'); s.value = '${c}'; s.dispatchEvent(new Event('change', { bubbles: true }));`,
          ),
        );
      await elegir(otro);
      ver(
        'al cambiar el idioma en la página, cambia el panel y queda la oferta',
        (await hasta(() => enPanel(textosDe(otro)('extension.abrir')))) && /^Texto elegido/.test(await valor('aviso')),
      );
      await elegir(idioma);
      await hasta(() => enPanel(T('extension.abrir')));
    }

    await nav.abrir(`${s.url.replace('localhost', '127.0.0.1')}/ajena?p=${encodeURIComponent(n8n || s.url)}`);
    await dormir(1500);
    ver(
      'dentro de otra web no se muestra ni contesta',
      (await nav.marcoAjeno(() => getComputedStyle(document.body).display === 'none' && !document.getElementById('aviso').value)) &&
        (await nav.enOferta(() => window.respuestas.length)) === 0,
    );

    if (!n8n) {
      const { puerto } = s;
      await s.cerrar();
      await nav.panel(() => {
        document.getElementById('reintentar').click();
      });
      ver(
        'con el programa apagado, avisa qué abrir',
        await hasta(async () => /iniciar_n8n\.bat/.test(await mensaje()), 12000),
        await mensaje(),
      );
      for (const flowViejo of ['textos', 'pedazos']) {
        s = await levantar({ puerto, idioma, flowViejo });
        await nav.panel(() => {
          document.getElementById('reintentar').click();
        });
        ver(
          `página nueva con un flow viejo (sin los ${flowViejo}): dice que hay que reiniciarlo, no se queda esperando`,
          (await hasta(() => nav.marco(() => /falta reiniciarlo[\s\S]*needs a restart/.test(document.body.innerText)), 12000)) &&
            (await hasta(() => nav.panel(() => !document.getElementById('pagina').classList.contains('oculta')), 5000)),
          await mensaje(),
        );
        await s.cerrar();
      }
      s = await levantar({ puerto, idioma });
      await nav.panel(() => {
        document.getElementById('reintentar').click();
      });
      ver('al prenderlo, Reintentar conecta', await hasta(async () => !(await mensaje()), 12000), await mensaje());
    }
  } catch (e) {
    ver('la prueba terminó', false, e.stack);
  }
  await nav.cerrar().catch(() => {});
  await s.cerrar();
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* el navegador puede tardar en soltar la carpeta */
  }
  console.log(fallas ? `[${cual} ${idioma}] ${fallas} falla(s)` : `[${cual} ${idioma}] Todo OK`);
  process.exit(fallas ? 1 : 0);
})();
