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
let lista = false;      // la página ya contestó
let pendiente = null;   // última lectura, hasta que la página esté lista
let vista = 0;          // número de la última lectura mostrada
let saludos;

function avisar(texto, conBoton) {
  document.getElementById('mensaje').hidden = !texto;
  document.getElementById('texto').textContent = texto || '';
  document.getElementById('reintentar').hidden = !conBoton;
}

// Sin respuesta, n8n está apagado o es una versión anterior a la extensión
function conectar() {
  lista = false;
  pagina.classList.add('oculta');
  avisar('Conectando con el programa...');
  clearInterval(saludos);
  const inicio = Date.now();
  saludos = setInterval(() => {
    // La página corre aislada, sin origen propio: por eso "*". Este saludo no lleva nada de la oferta
    pagina.contentWindow.postMessage({ tipo: 'cv-hola', version: api.runtime.getManifest().version }, '*');
    if (Date.now() - inicio > 8000) avisar('No encuentro el programa.\nAbrí iniciar_n8n.bat y esperá a que se abra la página. Si ya está abierto, cerralo y volvé a abrirlo para que se actualice.', true);
  }, 400);
}

window.addEventListener('message', ev => {
  if (ev.source !== pagina.contentWindow || !ev.data || ev.data.tipo !== 'cv-lista' || lista) return;
  clearInterval(saludos);
  if (ev.data.api !== API) return avisar('La extensión y el programa son de versiones distintas. Actualizá los dos.', true);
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
document.getElementById('reintentar').addEventListener('click', () => { pagina.src = 'about:blank'; setTimeout(() => { pagina.src = DIRECCION; conectar(); }, 50); });
conectar();
