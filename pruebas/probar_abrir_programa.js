// Prueba lo que hay detrás de "Abrir el programa": que solo lo pueda llamar nuestra extensión, que no acepte otra cosa y que no abra dos.
// No abre nada. El recorrido completo está en pruebas/navegadores/abrir_programa.js.
// Uso: node pruebas/probar_abrir_programa.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { createHash } = require('crypto');
const { atender, leer, armar } = require('../scripts/navegador/abrir_programa.js');
const { ID_FIREFOX } = require('../scripts/empaquetar_extension.js');

const RAIZ = path.join(__dirname, '..');
const DIR = path.join(RAIZ, 'scripts', 'navegador');
let fallas = 0;
const ver = (nombre, ok, detalle = '') => {
  if (!ok) fallas++;
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${String(detalle).slice(0, 300)}`}`);
};
const json = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));

(async () => {
  const { key } = JSON.parse(fs.readFileSync(path.join(RAIZ, 'extension', 'manifest.json'), 'utf8'));
  const id = [...createHash('sha256').update(Buffer.from(key, 'base64')).digest().subarray(0, 16)]
    .map(b => String.fromCharCode(97 + (b >> 4), 97 + (b & 15)))
    .join('');
  const [c, f] = [json('chromium.json'), json('firefox.json')];
  ver('Chromium: solo nuestra extensión', c.allowed_origins.join() === `chrome-extension://${id}/`, c.allowed_origins);
  ver('Firefox: solo nuestra extensión', f.allowed_extensions.join() === ID_FIREFOX, f.allowed_extensions);
  const panel = fs.readFileSync(path.join(RAIZ, 'extension', 'panel.js'), 'utf8');
  ver(
    'el mismo nombre en todos lados',
    c.name === f.name &&
      panel.includes(`'${c.name}'`) &&
      fs.readFileSync(path.join(DIR, 'registrar.bat'), 'utf8').includes(`\\${c.name}"`) &&
      [c, f].every(x => fs.existsSync(path.join(DIR, x.path))),
  );

  let veces = 0;
  const con = (abierto, abriendo) => ({
    abierto: async () => abierto,
    abriendo: () => abriendo,
    abrir: async () => {
      veces++;
    },
  });
  const prueba = async (m, a, b) => {
    veces = 0;
    const r = await atender(m, con(a, b));
    return `${r.ok} ${r.estado || ''} ${veces}`;
  };
  ver('apagado: lo abre', (await prueba({ accion: 'abrir' }, false, false)) === 'true abriendo 1');
  ver('ya se está abriendo: no abre otro', (await prueba({ accion: 'abrir' }, false, true)) === 'true abriendo 0');
  ver('ya está abierto: no abre otro', (await prueba({ accion: 'abrir' }, true, false)) === 'true abierto 0');
  const raros = [null, 'abrir', {}, { accion: 'correr', ruta: 'calc.exe' }];
  ver(
    'cualquier otro pedido: no hace nada',
    (await Promise.all(raros.map(m => prueba(m, false, false)))).every(r => r === 'false  0'),
  );
  const m = armar({ accion: 'abrir' });
  ver(
    'lee el mensaje aunque llegue en partes',
    leer(m.subarray(0, 3)) === undefined && leer(m.subarray(0, 9)) === undefined && leer(m).accion === 'abrir',
  );
  ver(
    'un mensaje enorme o roto se rechaza',
    leer(Buffer.from([255, 255, 255, 0])) === null && leer(Buffer.concat([Buffer.from([2, 0, 0, 0]), Buffer.from('{x')])) === null,
  );

  const [exe, args] =
    process.platform === 'win32'
      ? ['cmd.exe', ['/d', '/c', path.join(DIR, c.path)]]
      : [process.execPath, [path.join(DIR, 'abrir_programa.js')]];
  const r = spawnSync(exe, args, { input: armar({ accion: 'otra' }), timeout: 60000 });
  ver('como lo llama el navegador: contesta solo la respuesta', r.stdout.equals(armar({ ok: false })), r.stdout + r.stderr);

  // conectar.bat: lo baja el panel, suelto, de la última release
  const html = fs.readFileSync(path.join(RAIZ, 'extension', 'panel.html'), 'utf8');
  const bajar = [...html.matchAll(/releases\/latest\/download\/([\w.-]+)"/g)]
    .map(x => x[1])
    .sort()
    .join();
  const ci = path.join(RAIZ, '.github', 'workflows', 'ci.yml');
  ver(
    'el panel baja archivos que la release tiene',
    bajar === 'conectar.bat,n8n-cv-ats.zip' &&
      (!fs.existsSync(ci) ||
        /gh release create "\$VERSION" n8n-cv-ats\.zip n8n-cv-ats\/scripts\/navegador\/conectar\.bat /.test(fs.readFileSync(ci, 'utf8'))),
    bajar,
  );
  if (process.platform === 'win32') {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv añ (x) & '));
    const conectar = (CV_IDIOMA = 'es') => {
      const s = spawnSync(`"${path.join(DIR, 'conectar.bat')}" "${tmp}"`, {
        shell: true,
        input: '',
        encoding: 'utf8',
        timeout: 20000,
        env: { ...process.env, CV_IDIOMA },
      });
      return `${s.status} ${s.stdout}`;
    };
    let s = conectar();
    ver('conectar: en esa carpeta no está', /^1 [^]*no está el programa/.test(s), s);
    s = conectar('en');
    ver('conectar: lo mismo en inglés', /^1 [^]*The program is not in that folder/.test(s) && !/[áéíóúñ]/.test(s.replace(tmp, '')), s);
    fs.writeFileSync(path.join(tmp, 'iniciar_n8n.bat'), '');
    s = conectar();
    ver('conectar: descargado sin instalar', /^1 [^]*falta instalarlo/.test(s) && s.includes(tmp), s);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(fallas ? `${fallas} falla(s)` : 'Todo OK');
  process.exit(fallas ? 1 : 0);
})();
