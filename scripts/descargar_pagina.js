// Descarga la página de una oferta. Si viene vacía porque el contenido se carga con JavaScript,
// la abre con Edge o Chrome sin ventana (--headless --dump-dom) y se queda con el HTML ya armado.
// Uso: node descargar_pagina.js <url en base64>
//   (en base64 para que cmd.exe no interprete los & % " de la URL)
// Imprime en stdout un JSON: { ok, html, metodo: 'directa'|'navegador', avisos } o { ok: false, message }.
// Siempre sale con código 0: el nodo siguiente decide si es un error.
// No abre direcciones de esta PC ni de la red local, tampoco si se llega por una redirección. CV_PERMITIR_LOCAL
// habilita un servidor (localhost:8080), solo para las pruebas.
// Los controles anti-bots no se esquivan: si aparece uno, se avisa para que el usuario guarde la página a mano.
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const dns = require('dns').promises;
const { spawn } = require('child_process');

const salir = obj => process.stdout.write(JSON.stringify(obj), () => process.exit(0));

const MINIMO_VISIBLE = 1500;
const ESPERA_NAVEGADOR_MS = 45000;
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'es-AR,es;q=0.9,en;q=0.8' };

const textoVisible = h => String(h || '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const tieneJobPosting = h => /<script[^>]*application\/ld\+json[^>]*>[\s\S]*?JobPosting/i.test(String(h || ''));
const pareceVacia = h => !tieneJobPosting(h) && textoVisible(h).length < MINIMO_VISIBLE;

// Páginas que no son la oferta: controles anti-bots o pedidos de inicio de sesión.
// Solo se mira si la página casi no tiene texto: los formularios reales de postulación también traen reCAPTCHA.
function bloqueo(h) {
  if (!pareceVacia(h)) return '';
  const t = textoVisible(h);
  if (/security check|enable javascript and cookies|verify you are (a )?human|checking your browser|are you a robot|captcha|access denied/i.test(t)
    || /cf-challenge|challenge-platform|cf_chl_|px-captcha/i.test(String(h || '').slice(0, 200000)))
    return 'El sitio bloquea las descargas automáticas (control anti-bots). Abrí la oferta en tu navegador, copiá el texto del aviso y pegalo en la página (o guardala con Ctrl+S y subí el .html).';
  if (/authwall|sign in to (view|see)|inici(a|á) sesi(o|ó)n para (ver|continuar)/i.test(t))
    return 'El sitio pide iniciar sesión para ver la oferta. Abrila en tu navegador con tu cuenta, copiá el texto del aviso y pegalo en la página (o guardala con Ctrl+S y subí el .html).';
  return '';
}

// Navegadores instalados, en orden de preferencia (CV_NAVEGADOR primero). Se prueban de a uno: si uno no
// devuelve nada (por ejemplo, Edge con una actualización a medio instalar se cierra enseguida), sigue el próximo.
function buscarNavegadores() {
  const propio = process.env.CV_NAVEGADOR ? [process.env.CV_NAVEGADOR] : [];
  const candidatos = process.platform === 'win32'
    ? [
      path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft\\Edge\\Application\\msedge.exe'),
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe'),
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
      path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe'),
      path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    ]
    : (process.env.PATH || '').split(':').flatMap(d =>
      ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].map(n => path.join(d, n)));
  return [...new Set([...propio, ...candidatos.filter(c => c && fs.existsSync(c))])];
}

// Direcciones que no son de internet: esta PC, la red local y rangos reservados
const INTERNAS = new net.BlockList();
for (const [red, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]) INTERNAS.addSubnet(red, bits, 'ipv4');
for (const [red, bits] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) INTERNAS.addSubnet(red, bits, 'ipv6');
const permitido = process.env.CV_PERMITIR_LOCAL || '';

class DireccionInterna extends Error {}
async function exigirPublica(url) {
  if (permitido && new URL(url).host === permitido) return;
  const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
  const ips = net.isIP(host) ? [{ address: host, family: net.isIP(host) }] : await dns.lookup(host, { all: true });
  // BlockList reconoce sola las IPv4 escritas como IPv6 (::ffff:127.0.0.1)
  if (ips.some(ip => INTERNAS.check(ip.address, ip.family === 6 ? 'ipv6' : 'ipv4')))
    throw new DireccionInterna('La dirección apunta a esta PC o a tu red local, no a una oferta publicada. Revisá la URL.');
}

// Sigue las redirecciones a mano para revisar cada destino antes de abrirlo
async function descargaDirecta(url) {
  for (let salto = 0; salto < 10; salto++) {
    await exigirPublica(url);
    const r = await fetch(url, { headers: HEADERS, redirect: 'manual', signal: AbortSignal.timeout(20000) });
    const destino = r.status >= 300 && r.status < 400 && r.headers.get('location');
    if (!destino) return { html: await r.text(), estado: r.status };
    url = new URL(destino, url).href;
    if (!/^https?:/i.test(url)) throw new Error('la página redirige a una dirección que no es http ni https');
  }
  throw new Error('la página redirige demasiadas veces');
}

// El navegador sigue solo las redirecciones hechas con JavaScript: se le cierran los nombres y direcciones locales
const REGLAS_NAVEGADOR = ['localhost', '*.localhost', '*.local', '0.*', '10.*', '127.*', '169.254.*', '192.168.*', '[::*', '[fc*', '[fd*', '[fe80*',
  ...Array.from({ length: 16 }, (_, i) => `172.${16 + i}.*`)].map(h => `MAP ${h} ~NOTFOUND`)
  .concat(permitido ? [`EXCLUDE ${permitido.split(':')[0]}`] : []).join(' , ');

function conNavegador(url, navegador) {
  return new Promise(resolve => {
    const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-navegador-'));
    const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
      `--user-data-dir=${perfil}`, '--virtual-time-budget=15000', `--host-resolver-rules=${REGLAS_NAVEGADOR}`,
      '--dump-dom', url];
    let out = '';
    let err = '';
    let hijo;
    const terminar = res => {
      clearTimeout(limite);
      setTimeout(() => { try { fs.rmSync(perfil, { recursive: true, force: true }); } catch { /* queda en temp */ } }, 500);
      resolve(res);
    };
    const limite = setTimeout(() => { try { hijo.kill(); } catch { /* ya terminó */ } }, ESPERA_NAVEGADOR_MS);
    try {
      hijo = spawn(navegador, args, { windowsHide: true });
    } catch (e) {
      return terminar({ html: '', error: e.message });
    }
    hijo.stdout.on('data', d => { out += d; });
    hijo.stderr.on('data', d => { err += d; });
    hijo.on('error', e => terminar({ html: '', error: e.message }));
    hijo.on('close', () => terminar({ html: out, error: out ? '' : err.trim().slice(0, 300) }));
  });
}

(async () => {
  let url;
  try {
    url = Buffer.from(String(process.argv[2] || ''), 'base64').toString('utf8').trim();
  } catch { url = ''; }
  if (!/^https?:\/\/[^\s/]+/i.test(url)) return salir({ ok: false, message: 'La URL de la oferta tiene que empezar con http:// o https://.' });

  const avisos = [];
  let directa = { html: '', estado: 0 };
  let errorDirecta = '';
  try { directa = await descargaDirecta(url); } catch (e) {
    if (e instanceof DireccionInterna) return salir({ ok: false, message: e.message });
    errorDirecta = String(e.cause && e.cause.message || e.message);
  }

  let html = directa.html;
  let metodo = 'directa';
  if (!html || pareceVacia(html) || bloqueo(html)) {
    const navegadores = buscarNavegadores();
    for (const navegador of navegadores) {
      const r = await conNavegador(url, navegador);
      if (r.html && textoVisible(r.html).length > textoVisible(html).length) { html = r.html; metodo = 'navegador'; break; }
      if (!html && r.error) errorDirecta = errorDirecta || r.error;
      if (r.html) break; // abrió bien pero no había más texto: no tiene sentido probar otro
    }
    if (!navegadores.length && html) {
      avisos.push('La página parece cargar la oferta con JavaScript y no encontré Edge ni Chrome para abrirla. Abrila en el navegador, copiá el texto del aviso y pegalo en la página.');
    }
  }

  if (!html) return salir({ ok: false, message: `No pude descargar la oferta: ${errorDirecta || 'la página vino vacía'}. Abrila en el navegador, copiá el texto del aviso y pegalo en la página.` });
  const motivo = bloqueo(html);
  if (motivo) return salir({ ok: false, bloqueo: true, message: motivo });
  if (metodo === 'navegador') avisos.push('La oferta se carga con JavaScript: la descargué abriéndola con el navegador sin ventana.');
  if (directa.estado >= 400 && metodo === 'directa') avisos.push(`El sitio respondió con el código ${directa.estado}: revisá que la URL sea la de la oferta.`);
  salir({ ok: true, html, metodo, avisos });
})().catch(e => salir({ ok: false, message: `No pude descargar la oferta: ${e.message}` }));
