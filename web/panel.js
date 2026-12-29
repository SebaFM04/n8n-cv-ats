// ===================== Panel de la extensión =====================
// La extensión (carpeta extension/) muestra esta página en un panel lateral y le pasa la oferta que leyó. Solo puede completar
// el formulario: adaptar es siempre un clic en esta página. La clave local no sale de acá.
// En Chromium el ID sale de la clave pública del manifest y es el mismo en todas las PC. Firefox usa uno distinto en cada instalación.
const EXTENSION_ID = 'pppfdlilmifgiibjcgmlfcdenkmpbkmc';
const EXTENSION_ACTUAL = '1.3.0';
const esExtension = origen => origen === `chrome-extension://${EXTENSION_ID}` || /^moz-extension:\/\/[0-9a-f-]{36}$/.test(origen);
const versionMenor = (a, b) => { const [x, y] = [a, b].map(v => String(v).split('.').map(Number)); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
let origenPanel = '';  // para avisarle el idioma si cambia
const avisarIdioma = () => window.parent.postMessage({ tipo: 'cv-lista', api: 1, idioma: T.idioma }, origenPanel);
let enEspera = null;   // oferta que llegó mientras se adaptaba otra

window.addEventListener('message', ev => {
  if (ev.source !== window.parent || window.parent === window || !esExtension(ev.origin)) return;
  const d = ev.data || {};
  if (d.tipo === 'cv-hola') {
    if (!enPanel) {
      enPanel = true;
      raiz.classList.add('panel');
      if (versionMenor(d.version, EXTENSION_ACTUAL)) panelAviso('version', T(/^moz/.test(ev.origin) ? 'panel.version_firefox' : 'panel.version'));
      irA('adaptar');
    }
    origenPanel = ev.origin;
    avisarIdioma();
  } else if (d.tipo === 'cv-oferta' && enPanel) {
    const o = d.oferta || {};
    const t = (v, max) => String(v || '').slice(0, max);
    const oferta = { url: /^https?:\/\//i.test(o.url) ? t(o.url, 2000) : '', puesto: t(o.puesto, 120), empresa: t(o.empresa, 120), texto: t(o.texto, 15000),
      senales: Array.isArray(o.senales) ? o.senales.slice(0, 100) : [], revisar: !!o.revisar };
    if (ocupado.adaptar) { enEspera = oferta; panelAviso('espera', T('panel.espera')); } else cargarOferta(oferta);
  }
});

function panelAviso(id, texto, boton) {
  document.getElementById(`panel-${id}`)?.remove();
  if (!texto) return;
  $('panel-avisos').insertAdjacentHTML('beforeend', `<div class="aviso" id="panel-${id}">${esc(texto)}${boton ? ` <button type="button" class="quitar">${esc(boton)}</button>` : ''}</div>`);
}
// La oferta nueva no entra sola: taparía el resultado que acaba de salir
function avisarEnEspera() {
  if (!enEspera) return;
  panelAviso('espera', T(enEspera.puesto ? 'panel.otra_puesto' : 'panel.otra', { puesto: enEspera.puesto }), T('panel.cargarla'));
  $('panel-espera').querySelector('button').addEventListener('click', () => { const o = enEspera; enEspera = null; cargarOferta(o); });
}
$('panel-volver').addEventListener('click', () => irA('adaptar'));

let lectura = 0;
async function cargarOferta(o) {
  leida = o;
  panelAviso('espera');
  irA('adaptar');
  $('url').value = o.url; $('aviso').value = o.texto; $('puesto').value = o.puesto; $('empresa').value = o.empresa;
  avisarArchivo();
  salida('adaptar').querySelector('.peligro').hidden = true;
  salida('adaptar').querySelector('.resultado').hidden = true;
  panelAviso('revisar', o.revisar ? T('panel.revisar') : !o.puesto || !o.empresa ? T('panel.completar') : '');
  window.scrollTo(0, 0);
  // Qué ATS usa y cuántas palabras del aviso tenés: no usa Claude
  const n = ++lectura;
  panelAviso('ats', T('panel.detectando'));
  panelAviso('ordenes');
  const datos = new FormData();
  for (const [k, v] of Object.entries({ modo: 'detectar', url: o.url, aviso: o.texto, puesto: o.puesto, empresa: o.empresa, desde: 'extension', senales: JSON.stringify(o.senales) })) datos.append(k, v);
  let texto = '';
  let ordenes = '';
  try {
    const j = await pedir(datos);
    if ((j.ordenes || []).some(x => x.tipo === 'orden')) ordenes = T('panel.ordenes');
    texto = [T(`panel.ats_${j.ats.tipo}`, { nombre: j.ats.nombre }), j.cobertura && j.cobertura.total ? T('panel.cobertura', { a: j.cobertura.tenes, b: j.cobertura.total }) : ''].filter(Boolean).join(' ');
  } catch (err) { texto = T('panel.error_ats', { motivo: err.message }); }
  if (n !== lectura) return;
  panelAviso('ats', texto);
  panelAviso('ordenes', ordenes);
}
