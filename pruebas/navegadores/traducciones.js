// Recorre la página entera con un idioma falso que pone cada texto entre ⟦ ⟧: lo que aparezca sin marcas quedó sin traducir.
// También carga un idioma malicioso, para confirmar que una traducción nunca se ejecuta, y prueba el cambio de idioma sin perder lo escrito.
// Uso: cd pruebas/navegadores && npm install && node traducciones.js [carpeta para guardar capturas en cada idioma]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch } = require('puppeteer-core');
const { servir } = require('../../scripts/idiomas.js');
const { catalogos } = require('../../scripts/textos_node.js');

const CAPTURAS = process.argv[2]; // de a una: Chrome no captura pestañas de fondo
let fallas = 0;
const ver = (nombre, ok, detalle = '') => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${String(detalle).slice(0, 1500)}`}`);
  if (!ok) fallas++;
};
const con = (catalogo, f) => Object.fromEntries(Object.entries(catalogo).map(([k, v]) => [k, k.startsWith('_') ? v : f(v)]));
const SECCIONES = ['detectar', 'adaptar', 'postulaciones', 'mis-ats', 'mi-cv', 'convertir'];

// Textos visibles fuera de ⟦ ⟧. Se saltea lo que no es del programa: el CV, los nombres de archivo, los datos de la oferta
const SUELTOS = () => {
  const ajeno = 'pre, script, style, code, .marca-sub, #idioma-pagina, [data-dato]';
  const out = new Set();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let dentro = 0;
  while (w.nextNode()) {
    const n = w.currentNode;
    let suelto = '';
    for (const c of n.data) {
      if (c === '⟦') dentro++;
      else if (c === '⟧') dentro--;
      else if (!dentro) suelto += c;
    }
    if (/\p{L}{2}/u.test(suelto) && !n.parentElement.closest(ajeno)) out.add(suelto.trim().replace(/\s+/g, ' '));
  }
  for (const e of document.querySelectorAll('[placeholder], [title], [aria-label]'))
    for (const a of ['placeholder', 'title', 'aria-label']) {
      const v = e.getAttribute(a);
      if (v && /\p{L}{2}/u.test(v.replace(/⟦[\s\S]*⟧/g, ''))) out.add(`${a}: ${v}`);
    }
  return [...out];
};
// Lo que queda igual en todos los idiomas: el CV y las postulaciones de ejemplo, los nombres de ATS y de tecnologías, los formatos
const { ATS_LISTA, PORTALES } = require('../../scripts/ats_detector.js');
const { TERMINOS } = require('../../scripts/cobertura.js');
const DATOS = [
  fs.readFileSync(path.join(__dirname, '../../cv_ejemplo.md'), 'utf8'),
  ...[...ATS_LISTA, ...PORTALES].map(a => a.nombre),
  JSON.stringify(TERMINOS),
  fs.readFileSync(path.join(__dirname, '../../scripts/idiomas.js'), 'utf8').match(/if \(ruta === 'postulaciones'\)[\s\S]*?\n  }/)[0],
  'ATS X ats-x.com PDF DOCX TeX TXT MD Markdown LaTeX Word CSV GitHub Lever Acme Buenos Aires JSON https:// Backend Developer Jr. otro-ats.com jobs.lever.co empresa.com senior 40 % VOLUNTARIADO OTRA SECCIÓN',
  'cv.json informe.md CV_Juana_Ejemplo',
]
  .join('\n')
  .replace(/\*\*?|\s+/g, ' ')
  .replace(/ +/g, ' ')
  .toLowerCase();
const esDato = x =>
  x
    .replace(/^placeholder: /, '')
    .toLowerCase()
    .split(/\s*[·|,():]\s*|\s+(?:docker|senior)$|\. /)
    .every(p => !p || DATOS.includes(p.replace(/^[\s.]+|[\s.]+$/g, '')));

async function recorrer(p, url, alPasar) {
  await p.goto(`${url}#detectar`);
  await p.evaluate(() => document.fonts.ready);
  const ir = async s => {
    await p.evaluate(x => {
      location.hash = x;
    }, s);
    await new Promise(r => setTimeout(r, 250));
  };
  for (const s of SECCIONES) {
    await ir(s);
    await p.evaluate(() =>
      document.querySelectorAll('details').forEach(d => {
        d.open = true;
      }),
    );
    await alPasar(s);
  }
  const pedir = async (seccion, nombre, campos) => {
    await ir(seccion);
    await p.evaluate(async c => {
      const d = new FormData();
      for (const [k, v] of Object.entries(c)) d.append(k, v);
      const j = await (await fetch(api('procesar'), { method: 'POST', body: d })).json();
      if (j.ok) mostrarResultado(j);
      else mostrarError(j.message);
    }, campos);
    await new Promise(r => setTimeout(r, 200));
    await p.evaluate(() =>
      document.querySelectorAll('details').forEach(d => {
        d.open = true;
      }),
    );
    await alPasar(nombre);
  };
  await pedir('detectar', 'resultado de detectar', { modo: 'detectar' });
  await pedir('detectar', 'resultado sin ATS', { modo: 'detectar', puesto: 'desconocido' });
  await pedir('adaptar', 'resultado de adaptar', { modo: 'adaptar' });
  await pedir('convertir', 'resultado de convertir', { modo: 'convertir' });
  await pedir('convertir', 'resultado de traducir', { modo: 'traducir' });
  await pedir('mi-cv', 'resultado de ordenar', { modo: 'ordenar' });
  await pedir('adaptar', 'error', { modo: 'adaptar', puesto: 'error' });
}

(async () => {
  const exe =
    process.env.CV_NAVEGADOR ||
    (process.platform === 'win32' ? path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe') : '/usr/bin/google-chrome');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-trad-'));
  const b = await launch({
    executablePath: exe,
    headless: true,
    pipe: true,
    userDataDir: tmp,
    args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--lang=es'],
  });
  const reales = catalogos();
  const abrir = async (idioma, todos, ancho = 1200) => {
    const s = await servir({ idioma, puerto: 0, todos });
    const p = await b.newPage();
    await p.setViewport({ width: ancho, height: 900 });
    const errores = [];
    p.on('pageerror', e => errores.push(e.message));
    return {
      p,
      errores,
      url: `http://localhost:${s.address().port}/webhook/cv`,
      cerrar: async () => {
        await p.close();
        s.closeAllConnections();
        s.close();
      },
    };
  };
  try {
    // 1) Nada sin traducir
    const falso = await abrir('qq', { ...reales, qq: { ...con(reales.es, v => `⟦${v}⟧`), _idioma: 'Falso' } });
    const sueltos = {};
    await recorrer(falso.p, falso.url, async donde => {
      for (const x of await falso.p.evaluate(SUELTOS)) if (!esDato(x)) (sueltos[x] = sueltos[x] || []).push(donde);
    });
    ver(
      'no queda ningún texto sin traducir en la página',
      !Object.keys(sueltos).length,
      '\n' +
        Object.entries(sueltos)
          .map(([k, v]) => `   ${k.slice(0, 120)}   (${v[0]})`)
          .join('\n'),
    );
    ver('sin errores al recorrerla', !falso.errores.length, falso.errores.join(' | '));
    await falso.cerrar();

    // 2) Una traducción maliciosa se ve como texto
    const veneno =
      '<img src=x onerror="window.hackeado=1"><script>window.hackeado=1</script>"\' onmouseover="window.hackeado=1" [x](javascript:window.hackeado=1) </script><script>window.hackeado=1</script>';
    const malo = await abrir('zz', {
      ...reales,
      zz: { ...con(reales.es, v => veneno + (v.match(/\{\w+\}/g) || []).join(' ')), _idioma: veneno },
    });
    let colados = 0;
    await recorrer(malo.p, malo.url, async () => {
      colados += await malo.p.evaluate(
        () => document.querySelectorAll('img[src="x"], [onerror], [onmouseover], a[href^="javascript"]').length + (window.hackeado ? 1 : 0),
      );
    });
    ver('un idioma malicioso no logra ejecutar nada', colados === 0 && !malo.errores.length, `${colados} ${malo.errores.join(' | ')}`);
    await malo.cerrar();

    // 3) Cambiar de idioma no pierde lo que estabas escribiendo
    const c = await abrir('es', reales);
    await c.p.goto(`${c.url}#adaptar`);
    await c.p.evaluate(() => {
      document.querySelector('#aviso').value = 'texto a medio escribir';
    });
    const antes = await c.p.evaluate(() => document.querySelector('.menu').textContent);
    await c.p.select('#idioma-pagina', 'en');
    const luego = await c.p.evaluate(() => [
      document.querySelector('.menu').textContent,
      document.querySelector('#aviso').value,
      document.documentElement.lang,
    ]);
    ver(
      'cambia en el momento y conserva lo escrito',
      luego[0] !== antes && luego[1] === 'texto a medio escribir' && luego[2] === 'en',
      JSON.stringify(luego),
    );
    await c.p.evaluate(() => {
      location.hash = 'mi-cv';
    });
    await new Promise(r => setTimeout(r, 500));
    const editado = await c.p.evaluate(() => {
      const e = [...document.querySelectorAll('#editor input, #mi-cv input, input')].find(x => /juana/i.test(x.value));
      if (!e) return null;
      e.value = 'EDITADO';
      e.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    });
    await c.p.select('#idioma-pagina', 'es');
    await new Promise(r => setTimeout(r, 200));
    ver(
      'con el editor del CV a medio completar, también',
      editado && (await c.p.evaluate(() => [...document.querySelectorAll('input')].some(x => x.value === 'EDITADO'))),
      editado,
    );
    ver('sin errores al cambiar de idioma', !c.errores.length, c.errores.join(' | '));
    await c.cerrar();

    // 4) Un idioma a medio traducir completa con inglés; uno que no está cae en inglés
    const medio = await abrir('auto', { ...reales, pt: { _idioma: 'Português', 'menu.mi_cv': 'Meu currículo' } });
    await medio.p.evaluateOnNewDocument(() => Object.defineProperty(navigator, 'languages', { get: () => ['pt-BR', 'pt'] }));
    await medio.p.goto(medio.url);
    const m = await medio.p.evaluate(() => [
      document.documentElement.lang,
      document.querySelector('[data-t="menu.mi_cv"]').textContent,
      document.querySelector('[data-t="menu.postularme"]').textContent,
      [...document.querySelector('#idioma-pagina').options].map(o => o.textContent).join(),
    ]);
    ver(
      'automático elige el idioma del navegador y lo que falta sale en inglés',
      m[0] === 'pt' && m[1] === 'Meu currículo' && m[2] === reales.en['menu.postularme'] && m[3].includes('Português'),
      JSON.stringify(m),
    );
    await medio.cerrar();

    // 5) Los textos entran: nada se sale a lo ancho, tampoco en el panel de la extensión
    const medir = async ([idioma, ancho]) => {
      const v = await abrir(idioma, reales, ancho);
      const anchos = [];
      await recorrer(v.p, v.url, async donde => {
        const x = await v.p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (x > 1) anchos.push(`${donde}: ${x}px`);
        if (CAPTURAS) {
          fs.mkdirSync(CAPTURAS, { recursive: true });
          await v.p.bringToFront();
          await v.p.screenshot({ path: path.join(CAPTURAS, `${idioma}_${ancho}_${donde.replace(/\W+/g, '_')}.png`), fullPage: true });
        }
      });
      ver(`${idioma}, ${ancho}px: nada se sale a lo ancho`, !anchos.length && !v.errores.length, [...anchos, ...v.errores].join(' | '));
      await v.cerrar();
    };
    const casos = Object.keys(reales).flatMap(i => [
      [i, 1200],
      [i, 380],
    ]);
    if (CAPTURAS) for (const c of casos) await medir(c);
    else await Promise.all(casos.map(medir));
  } finally {
    await b.close();
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  }
  console.log(fallas ? `\n${fallas} falla(s)` : '\nTodo OK');
  process.exit(fallas ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
