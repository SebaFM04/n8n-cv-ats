// Muestra la página del programa (n8n en esta PC) y le pasa la oferta leída. No conoce la clave local ni puede arrancar una adaptación.
const api = globalThis.browser || globalThis.chrome;
const API = 1; // formato de los mensajes entre el panel y la página
const pagina = document.getElementById('pagina');
const DIRECCION = pagina.src;
const MOTIVOS = {
  linkedin: 'En LinkedIn no leo la oferta sola, porque sus reglas no lo permiten.\nSeleccioná el texto del aviso con el mouse y tocá el ícono de nuevo.',
  dudosa: 'No estoy segura de cuál es la oferta en esta página.\nSeleccioná el texto del aviso con el mouse y tocá el ícono de nuevo.',
  pagina: 'Esta página no se puede leer.\nAbrí la oferta en una pestaña común y tocá el ícono.',
  vacio: 'Abrí una oferta y tocá el ícono de la extensión.',
};
const SIN_PROGRAMA = ['El programa no está abierto.\nAbrilo desde acá o con iniciar_n8n.bat.', 'abrir', 'reintentar', 'instalar'];
let lista = false;      // la página ya contestó
let pendiente = null;   // última lectura, hasta que la página esté lista
let vista = 0;          // número de la última lectura mostrada
let saludos;
const PROGRAMA = 'com.cv_postulaciones.programa'; // scripts\navegador, lo registra iniciar_n8n.bat
const WINDOWS = /Windows/.test(navigator.userAgent);

// botones: "abrir", "carpeta" (baja conectar.bat, que pregunta dónde está el programa), "reintentar" e "instalar" (para quien solo bajó la extensión)
function avisar(texto, ...botones) {
  document.getElementById('mensaje').hidden = !texto;
  document.getElementById('texto').textContent = texto || '';
  for (const b of ['abrir', 'carpeta', 'reintentar', 'instalar']) document.getElementById(b).hidden = !botones.includes(b) || (/abrir|carpeta/.test(b) && !WINDOWS);
}

const recargar = () => { pagina.src = 'about:blank'; setTimeout(() => { pagina.src = DIRECCION; }, 50); };
// Saluda a la página hasta que conteste. Sin respuesta, n8n está apagado o es una versión anterior a la extensión
function conectar({ texto = 'Conectando con el programa...', espera = 8000, insistir = 0, botones = [], alFallar = SIN_PROGRAMA } = {}) {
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
  if (ev.source !== pagina.contentWindow || !ev.data || ev.data.tipo !== 'cv-lista' || lista) return;
  clearInterval(saludos);
  if (ev.data.api !== API) return avisar('La extensión y el programa son de versiones distintas. Actualizá los dos.', 'reintentar');
  lista = true;
  pagina.classList.remove('oculta');
  mostrar();
});

function mostrar() {
  if (!lista) return;
  if (!pendiente) return avisar(vista ? '' : MOTIVOS.vacio);
  const o = pendiente;
  pendiente = null;
  avisar(o.ok ? '' : MOTIVOS[o.motivo] || MOTIVOS.dudosa);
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
  if (!permitido) { avisar('Sin ese permiso no puedo abrir el programa.\nAbrilo vos con iniciar_n8n.bat y tocá Reintentar.', 'abrir', 'reintentar'); return; }
  // En Chrome y Edge el permiso recién dado no le llega al panel que ya está abierto: se recarga y sigue solo
  if (!api.runtime.sendNativeMessage) { location.hash = 'abrir'; location.reload(); return; }
  await abrirYa();
}
async function abrirYa() {
  clearInterval(saludos);
  avisar('Abriendo el programa...');
  let r;
  try { r = await api.runtime.sendNativeMessage(PROGRAMA, { accion: 'abrir' }); } catch { /* no está registrado: no está instalado o es de una versión anterior */ }
  if (!r || !r.ok) return avisar('No encontré el programa en esta PC.\nSi ya lo tenés, indicame en qué carpeta está. Es una sola vez.', 'carpeta', 'reintentar', 'instalar');
  recargar();
  if (r.estado === 'abierto') return conectar({ espera: 20000, insistir: 5000, alFallar: ['El programa está abierto, pero no contesta.\nCerrá su ventana y volvé a abrirlo para que se actualice.', 'abrir', 'reintentar'] });
  conectar({ texto: 'Abriendo el programa...\nPuede tardar un minuto, o más si se está actualizando. Queda en una ventana minimizada: no la cierres.', espera: 240000, insistir: 5000,
    alFallar: ['El programa no terminó de abrir.\nMirá qué dice su ventana en la barra de tareas.', 'abrir', 'reintentar'] });
}
document.getElementById('abrir').addEventListener('click', abrirPrograma);
// El navegador no deja que una extensión vea carpetas ni abra archivos: lo hace conectar.bat, y el panel espera a que el programa conteste
document.getElementById('carpeta').addEventListener('click', () => {
  conectar({ texto: '1. Abrí conectar.bat desde las descargas del navegador.\n2. Elegí iniciar_n8n.bat en la carpeta del programa.\nDespués me conecto sola.\n\nSi Windows avisa que no lo conoce, tocá "Más información" y "Ejecutar de todas formas".',
    botones: ['carpeta', 'reintentar'], espera: 600000, insistir: 5000 });
});
if (location.hash === '#abrir') { history.replaceState(null, '', location.pathname); abrirYa(); } else conectar();
