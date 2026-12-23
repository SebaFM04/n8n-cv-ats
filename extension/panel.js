// Muestra la página del programa (n8n en esta PC) y le pasa la oferta leída. No conoce la clave local ni puede arrancar una adaptación.
const api = globalThis.browser || globalThis.chrome;
const API = 1; // formato de los mensajes entre el panel y la página
const pagina = document.getElementById('pagina');
const DIRECCION = pagina.src;
const MOTIVOS = ['linkedin', 'dudosa', 'pagina', 'vacio']; // por qué no se leyó la oferta: cada uno tiene su texto
const SIN_PROGRAMA = ['sin_programa', 'abrir', 'reintentar', 'instalar'];

// Los textos están en _locales/, que arma scripts/idiomas.js con los archivos de idiomas/. No se usa i18n.getMessage porque solo conoce el
// idioma del navegador: acá manda el que se eligió en la página, que lo avisa al conectarse. Hasta entonces, el de la última vez
let textos = {};
let idioma = '';
let ultimoAviso = [];
const t = clave => (textos[clave] ? textos[clave].message : '');
const leerTextos = codigo => fetch(`_locales/${codigo}/messages.json`).then(r => r.json()).catch(() => null);
async function ponerIdioma(pedido) {
  if (!/^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8})*$/.test(pedido) || pedido === idioma) return;
  idioma = pedido;
  const codigo = pedido.replace(/-/g, '_');
  const nuevos = await leerTextos(codigo) || await leerTextos(codigo.split('_')[0]) || await leerTextos('en');
  if (idioma !== pedido || !nuevos) return; // mientras tanto se eligió otro
  textos = nuevos;
  document.documentElement.lang = pedido;
  document.title = pagina.title = t('nombre');
  for (const e of document.querySelectorAll('[data-t]')) escribir(e, t(e.dataset.t));
  document.getElementById('guia').href = t('guia_enlace').startsWith('https://github.com/SebaFM04/') ? t('guia_enlace') : 'https://github.com/SebaFM04/n8n-cv-ats';
  avisar(...ultimoAviso);
}
// Lo que va entre ** sale en negrita. Nunca se interpreta como HTML
function escribir(e, texto) {
  e.replaceChildren(...texto.split('**').map((x, i) => { if (i % 2 === 0) return x; const b = document.createElement('b'); b.textContent = x; return b; }));
}
let lista = false;      // la página ya contestó
let pendiente = null;   // última lectura, hasta que la página esté lista
let vista = 0;          // número de la última lectura mostrada
let saludos;
const PROGRAMA = 'com.cv_postulaciones.programa'; // scripts\navegador, lo registra iniciar_n8n.bat
const WINDOWS = /Windows/.test(navigator.userAgent);

// clave: qué texto mostrar (nada: se ve la página). botones: "abrir", "carpeta" (baja conectar.bat, que pregunta dónde está el programa), "reintentar" e "instalar" (para quien solo bajó la extensión)
function avisar(clave, ...botones) {
  ultimoAviso = [clave, ...botones];
  document.getElementById('mensaje').hidden = !clave;
  document.getElementById('texto').textContent = clave ? t(clave) : '';
  for (const b of ['abrir', 'carpeta', 'reintentar', 'instalar']) document.getElementById(b).hidden = !botones.includes(b) || (/abrir|carpeta/.test(b) && !WINDOWS);
}

const recargar = () => { pagina.src = 'about:blank'; setTimeout(() => { pagina.src = DIRECCION; }, 50); };
// Saluda a la página hasta que conteste. Sin respuesta, n8n está apagado o es una versión anterior a la extensión
function conectar({ texto = 'conectando', espera = 8000, insistir = 0, botones = [], alFallar = SIN_PROGRAMA } = {}) {
  lista = false;
  pagina.classList.add('oculta');
  avisar(texto, ...botones);
  clearInterval(saludos);
  const inicio = Date.now();
  let recarga = inicio;
  let aviso = false;
  saludos = setInterval(() => {
    // La página corre aislada, sin origen propio: por eso "*". Este saludo no lleva nada de la oferta
    pagina.contentWindow.postMessage({ tipo: 'cv-hola', version: api.runtime.getManifest().version }, '*');
    if (aviso) return;
    if (Date.now() - inicio > espera) { aviso = true; avisar(...alFallar); }
    else if (insistir && Date.now() - recarga > insistir) { recarga = Date.now(); recargar(); }
  }, 400);
}

window.addEventListener('message', ev => {
  if (ev.source !== pagina.contentWindow || !ev.data || ev.data.tipo !== 'cv-lista') return;
  if (typeof ev.data.idioma === 'string') { ponerIdioma(ev.data.idioma); localStorage.setItem('idioma', ev.data.idioma); } // también llega cuando se cambia en la página
  if (lista) return;
  clearInterval(saludos);
  if (ev.data.api !== API) return avisar('versiones', 'reintentar');
  lista = true;
  pagina.classList.remove('oculta');
  mostrar();
});

function mostrar() {
  if (!lista) return;
  if (!pendiente) return avisar(vista ? '' : 'vacio');
  const o = pendiente;
  pendiente = null;
  avisar(o.ok ? '' : MOTIVOS.includes(o.motivo) ? o.motivo : 'dudosa');
  if (o.ok) pagina.contentWindow.postMessage({ tipo: 'cv-oferta', oferta: o }, '*');
}
function recibir(lectura) {
  if (!lectura || lectura.n === vista) return;
  vista = lectura.n;
  pendiente = lectura;
  mostrar();
}

// Conexión con fondo.js, que se entera de que el panel se cerró cuando se corta (ver "actualizarse"). El navegador duerme a fondo.js
// cuando no lo usa y también la corta: se vuelve a conectar
function mantenerConexion() { api.runtime.connect({ name: 'panel' }).onDisconnect.addListener(() => setTimeout(mantenerConexion, 1000)); }
if (api.sidePanel) mantenerConexion();
api.runtime.onMessage.addListener(m => { if (m && m.tipo === 'lectura') recibir(m.lectura); });
api.runtime.sendMessage({ tipo: 'ultima' }).then(recibir, () => {});
document.getElementById('reintentar').addEventListener('click', () => { recargar(); conectar(); });

// Le pide a scripts\navegador\abrir_programa.js que abra iniciar_n8n.bat. El navegador pide permiso la primera vez, y solo como respuesta a un clic
async function abrirPrograma() {
  const permitido = await api.permissions.request({ permissions: ['nativeMessaging'] }).catch(() => false);
  clearInterval(saludos);
  if (!permitido) { avisar('sin_permiso', 'abrir', 'reintentar'); return; }
  // En Chrome y Edge el permiso recién dado no le llega al panel que ya está abierto: se recarga y sigue solo
  if (!api.runtime.sendNativeMessage) { location.hash = 'abrir'; location.reload(); return; }
  await abrirYa();
}
async function abrirYa() {
  clearInterval(saludos);
  avisar('abriendo');
  let r;
  try { r = await api.runtime.sendNativeMessage(PROGRAMA, { accion: 'abrir' }); } catch { /* no está registrado: no está instalado o es de una versión anterior */ }
  if (!r || !r.ok) return avisar('no_encontrado', 'carpeta', 'reintentar', 'instalar');
  recargar();
  if (r.estado === 'abierto') return conectar({ espera: 20000, insistir: 5000, alFallar: ['no_contesta', 'abrir', 'reintentar'] });
  conectar({ texto: 'abriendo_tarda', espera: 240000, insistir: 5000,
    alFallar: ['no_abrio', 'abrir', 'reintentar'] });
}
document.getElementById('abrir').addEventListener('click', abrirPrograma);
// El navegador no deja que una extensión vea carpetas ni abra archivos: lo hace conectar.bat, y el panel espera a que el programa conteste
document.getElementById('carpeta').addEventListener('click', () => {
  conectar({ texto: 'pasos',
    botones: ['carpeta', 'reintentar'], espera: 600000, insistir: 5000 });
});
ponerIdioma(localStorage.getItem('idioma') || api.i18n.getUILanguage());
if (location.hash === '#abrir') { history.replaceState(null, '', location.pathname); abrirYa(); } else conectar();
