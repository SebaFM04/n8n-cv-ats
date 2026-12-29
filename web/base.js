// Si algo falla en el script, mostrarlo en la página en vez de quedar sin respuesta
window.addEventListener('error', ev => {
  const caja = document.querySelector('.salida:not([hidden]) .peligro') || document.querySelector('.salida .peligro');
  if (!caja) return;
  caja.textContent = T('error.pagina', { motivo: ev.message });
  caja.hidden = false;
});
const BASE = location.pathname.replace(/\/+$/, '');
// Clave local que pone n8n al mostrar la página: sin ella los webhooks no responden (así no los puede usar otra web)
const TOKEN = '__TOKEN__';
const api = ruta => `${BASE}/${ruta}${ruta.includes('?') ? '&' : '?'}t=${TOKEN}&lang=${T.idioma}`;
// Los textos de cada sección están en idiomas/: seccion.<nombre>.titulo, .sub y, si tiene formulario, .boton y .espera
const SECCIONES = ['detectar', 'adaptar', 'convertir', 'postulaciones', 'mis-ats', 'mi-cv'];
let modo = 'detectar';
let enPanel = false;   // la página está dentro del panel de la extensión del navegador
let leida = null;      // última oferta que mandó la extensión: { url, texto, senales, ... }
let corrigiendo = false; // el editor está mostrando un CV adaptado, no el maestro
const ocupado = {};
const $ = id => document.getElementById(id);

// ===================== Textos e idioma de la página =====================
// Los textos están en idiomas/<codigo>.json (los pone n8n con "Preparar página"). T('clave') es texto común y TH('clave') va dentro de HTML, ya escapado.
const CATALOGOS = __IDIOMAS__;
const raiz = document.documentElement;
let T, TH;
function ponerIdioma(elegido) {
  const codigos = Object.keys(CATALOGOS);
  T = Textos.crear(CATALOGOS, codigos.includes(elegido) ? elegido : Textos.elegir(navigator.languages || [navigator.language], codigos));
  TH = T.html;
  raiz.lang = T.idioma;
  document.title = T('pagina.titulo');
  document.querySelectorAll('[data-t]').forEach(e => { e.innerHTML = TH(e.dataset.t); });
  for (const atributo of ['placeholder', 'title', 'aria-label']) document.querySelectorAll(`[data-t-${atributo}]`).forEach(e => e.setAttribute(atributo, T(e.getAttribute(`data-t-${atributo}`))));
}
ponerIdioma(raiz.dataset.idioma);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lista = items => `<ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;
const salida = m => document.querySelector(`.salida[data-modo="${m}"]`);

// Cada sección tiene su propio resultado: al cambiar de sección se oculta y al volver reaparece
function mostrarSeccion(m) {
  if (!SECCIONES.includes(m)) m = 'detectar';
  modo = m;
  document.querySelectorAll('.item').forEach(b => b.toggleAttribute('aria-current', b.dataset.seccion === m));
  document.querySelectorAll('.item').forEach(b => { if (b.dataset.seccion === m) b.setAttribute('aria-current', 'page'); });
  document.querySelectorAll('.salida').forEach(s => { s.hidden = s.dataset.modo !== m; });
  const version = corrigiendo && m === 'mi-cv';
  $('titulo').textContent = version ? T('cambios.corregir') : T(`seccion.${m}.titulo`);
  $('subtitulo').textContent = version ? T('version.sub') : T(`seccion.${m}.sub`);
  const esEditor = m === 'mi-cv';
  $('panel-volver').hidden = !enPanel || m === 'adaptar';
  $('form').hidden = esEditor || m === 'mis-ats' || m === 'postulaciones';
  $('postulaciones').hidden = m !== 'postulaciones';
  $('editor').hidden = !esEditor;
  $('mis-ats').hidden = m !== 'mis-ats';
  if (esEditor) { abrirEditor(); return; }
  if (m === 'mis-ats') { abrirMisAts(); return; }
  if (m === 'postulaciones') { abrirPostulaciones(); return; }
  $('bloque-oferta').hidden = m === 'convertir';
  $('bloque-cv').hidden = m === 'detectar';
  const conIa = m === 'adaptar' || (m === 'convertir' && traduce());
  $('bloque-idioma').hidden = m !== 'adaptar';
  $('bloque-traducir').hidden = m !== 'convertir';
  $('bloque-notas').hidden = !conIa;
  $('bloque-motor').hidden = !conIa;
  $('enviar-texto').textContent = m === 'convertir' && traduce() ? T('convertir.boton_traducir') : T(`seccion.${m}.boton`);
  $('notas').placeholder = m === 'convertir' ? T('notas.ej_traducir') : T('notas.ej_adaptar');
  ponerOcupado(m);
}
function irA(m) {
  try { if (location.hash !== '#' + m) history.replaceState(null, '', '#' + m); } catch { /* sin historial en el sandbox */ }
  mostrarSeccion(m);
}
document.querySelectorAll('.item').forEach(b => b.addEventListener('click', () => irA(b.dataset.seccion)));
window.addEventListener('hashchange', () => mostrarSeccion(location.hash.slice(1)));

// El botón de enviar refleja si la sección actual tiene un pedido en curso
function ponerOcupado(m) {
  const boton = $('enviar');
  boton.disabled = !!ocupado[m];
  boton.querySelector('.girador')?.remove();
  if (ocupado[m]) boton.insertAdjacentHTML('afterbegin', '<span class="girador" aria-hidden="true"></span>');
  if (!ocupado[m]) $('estado').textContent = '';
}

// Recordar con qué Claude prefiere trabajar. n8n sirve la página en un sandbox sin almacenamiento:
// ahí localStorage tira error, así que si no está disponible simplemente no se recuerda.
function leerPreferencia(clave) {
  try { return window.localStorage.getItem(clave); } catch { return null; }
}
function guardarPreferencia(clave, valor) {
  try { window.localStorage.setItem(clave, valor); } catch { /* sin almacenamiento */ }
}
const motorGuardado = leerPreferencia('motor');
if (motorGuardado) document.querySelectorAll('input[name=motor]').forEach(r => { r.checked = r.value === motorGuardado; });
document.querySelectorAll('input[name=motor]').forEach(r => r.addEventListener('change', () => guardarPreferencia('motor', r.value)));
const motorElegido = () => (document.querySelector('input[name=motor]:checked') || {}).value || 'claude_code';
// Idioma del CV adaptado (auto, es o en) y si "Convertir" traduce al inglés
const idiomaGuardado = leerPreferencia('idioma');
if (idiomaGuardado) document.querySelectorAll('input[name=idioma]').forEach(r => { r.checked = r.value === idiomaGuardado; });
document.querySelectorAll('input[name=idioma]').forEach(r => r.addEventListener('change', () => guardarPreferencia('idioma', r.value)));
const idiomaElegido = () => (document.querySelector('input[name=idioma]:checked') || {}).value || 'auto';
const traduce = () => (document.querySelector('input[name=convertir-como]:checked') || {}).value === 'traducir';
document.querySelectorAll('input[name=convertir-como]').forEach(r => r.addEventListener('change', () => mostrarSeccion(modo)));

// Zonas para soltar archivos
function prepararZona(zonaId, inputId) {
  const zona = $(zonaId), input = $(inputId), texto = zona.querySelector('[data-texto]');
  const mostrar = () => {
    const f = input.files[0];
    zona.classList.toggle('cargado', !!f);
    texto.innerHTML = f ? `${esc(f.name)} <button type="button" class="quitar">${TH('comun.quitar')}</button>` : TH(texto.dataset.t);
    const q = texto.querySelector('.quitar');
    if (q) q.addEventListener('click', e => { e.preventDefault(); input.value = ''; mostrar(); });
  };
  input.addEventListener('change', mostrar);
  zona.addEventListener('dragover', e => { e.preventDefault(); zona.classList.add('encima'); });
  zona.addEventListener('dragleave', () => zona.classList.remove('encima'));
  zona.addEventListener('drop', e => {
    e.preventDefault(); zona.classList.remove('encima');
    if (e.dataTransfer.files.length) { input.files = e.dataTransfer.files; mostrar(); }
  });
  return mostrar;
}
// Manda el texto pegado, después el archivo y después la URL: que se vea cuál, para no adaptar el CV a la oferta anterior
function avisarArchivo() {
  const f = $('archivo-oferta').files[0];
  const pegado = !!$('aviso').value.trim();
  const url = !!$('url').value.trim();
  $('aviso-datos').hidden = !pegado;
  const texto = pegado && (f || url) ? TH(url ? 'oferta.uso_texto_url' : 'oferta.uso_texto')
    : f && url ? TH('oferta.uso_archivo', { archivo: f.name }) : '';
  $('aviso-archivo').hidden = !texto;
  $('aviso-archivo').innerHTML = texto;
}
$('aviso').addEventListener('input', avisarArchivo);
$('archivo-oferta').addEventListener('change', avisarArchivo);
$('zona-oferta').addEventListener('drop', () => setTimeout(avisarArchivo));
$('zona-oferta').addEventListener('click', () => setTimeout(avisarArchivo));
$('url').addEventListener('input', avisarArchivo);
const zonas = [prepararZona('zona-oferta', 'archivo-oferta'), prepararZona('zona-cv', 'archivo-cv')];

// Manda el pedido a n8n y devuelve el JSON (o tira un error con el motivo)
async function pedir(datos, ruta = 'procesar') {
  const r = await fetch(api(ruta), { method: 'POST', body: datos });
  const texto = await r.text();
  let json;
  try { json = JSON.parse(texto); } catch { json = null; }
  if (!r.ok || !json || !json.ok) throw new Error((json && (json.message || json.error)) || texto.slice(0, 300) || T('error.http', { n: r.status }));
  return json;
}
const ayudaError = () => T('error.ayuda');
// Pasa un CV en PDF, DOCX, TeX, TXT o MD al Markdown del proyecto, sin IA (scripts/importar_cv.py): { md, texto, avisos }
const esMarkdown = f => /\.(md|markdown)$/i.test(f.name);
async function importarArchivo(archivo) {
  const datos = new FormData();
  datos.append('archivo', archivo);
  return pedir(datos, 'importar');
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const m = modo;
  if (ocupado[m]) return;
  salida(m).querySelector('.peligro').hidden = true;
  const url = $('url').value.trim();
  const oferta = $('archivo-oferta').files[0];
  const aviso = $('aviso').value.trim();
  if (m !== 'convertir' && !url && !oferta && !aviso) return mostrarError(T('oferta.falta'), m);
  if (url && m !== 'convertir' && !/^https?:\/\//i.test(url)) return mostrarError(T('oferta.url_mal'), m);

  const traducir = m === 'convertir' && traduce();
  const datos = new FormData();
  datos.append('modo', traducir ? 'traducir' : m);
  if (m !== 'convertir') { datos.append('url', url); if (oferta && !aviso) datos.append('oferta', oferta); }
  if (m !== 'convertir' && aviso) { datos.append('aviso', aviso); datos.append('puesto', $('puesto').value.trim()); datos.append('empresa', $('empresa').value.trim()); }
  // Las señales del ATS son de la oferta que leyó la extensión: si después cambiaste la URL, ya no corresponden
  if (m !== 'convertir' && aviso && leida && leida.url === url) { datos.append('desde', 'extension'); datos.append('senales', JSON.stringify(leida.senales)); }
  if (m === 'adaptar') datos.append('idioma', idiomaElegido());
  if (m === 'adaptar' || traducir) { datos.append('notas', $('notas').value.trim()); datos.append('motor', motorElegido()); }

  ocupado[m] = true;
  ponerOcupado(m);
  const cvSubido = m !== 'detectar' ? $('archivo-cv').files[0] : null;
  let convertido = '';
  if (cvSubido && !esMarkdown(cvSubido)) {
    // Otro formato: primero se pasa a Markdown sin IA
    $('estado').textContent = T('cv.leyendo');
    try {
      const imp = await importarArchivo(cvSubido);
      datos.append('cv', new File([imp.md], cvSubido.name.replace(/\.[^.]+$/, '') + '.md', { type: 'text/markdown' }));
      convertido = cvSubido.name;
    } catch (err) {
      ocupado[m] = false;
      ponerOcupado(m);
      return mostrarError(T('cv.error_leer', { motivo: err.message }), m);
    }
  } else if (cvSubido) datos.append('cv', cvSubido);
  const inicio = Date.now();
  const espera = T(traducir ? 'convertir.espera_traducir' : `seccion.${m}.espera`);
  const reloj = setInterval(() => { if (modo === m) $('estado').textContent = `${espera}... ${Math.round((Date.now() - inicio) / 1000)} s`; }, 500);
  try {
    mostrarResultado(await pedir(datos), m);
    // La página guardada ya se usó: si queda cargada, le gana a la URL de la próxima oferta. Al detectar se deja, para adaptar con la misma.
    if (oferta && m === 'adaptar') $('zona-oferta').querySelector('.quitar')?.click();
    if (convertido) salida(m).querySelector('.resultado').insertAdjacentHTML('afterbegin', `<div class="aviso">${TH('cv.convertido_aviso', { archivo: convertido })}</div>`);
  } catch (err) {
    mostrarError(T('error.no_termino', { motivo: err.message, ayuda: ayudaError() }), m);
  } finally {
    clearInterval(reloj);
    ocupado[m] = false;
    if (modo === m) ponerOcupado(m);
    if (m === 'adaptar') avisarEnEspera();
  }
});

function mostrarError(msg, m = modo) {
  const s = salida(m);
  s.querySelector('.peligro').textContent = msg;
  s.querySelector('.peligro').hidden = false;
  s.querySelector('.resultado').hidden = true;
}

// Frases del aviso para una IA, o que piden escribir algo puntual (scripts/texto_oferta.js). Un flow viejo no las manda
function bloqueOrdenes(ordenes) {
  return ['orden', 'palabra'].map(tipo => {
    const de = (ordenes || []).filter(x => x.tipo === tipo);
    return de.length ? `<div class="${tipo === 'orden' ? 'peligro' : 'aviso'}">${TH(`ordenes.${tipo}`)}${lista(de.map(x => `"${x.texto}"${x.oculto ? ` (${T('ordenes.escondida')})` : ''}`))}</div>` : '';
  }).join('');
}

function bloqueAts(a, oferta, avisos) {
  const tipo = a.tipo === 'portal' ? T('ats.portal') : a.tipo === 'ats' ? 'ATS' : '';
  const conf = a.tipo === 'ats' ? `<span class="pill ${esc(a.confianza)}">${TH(`ats.confianza.${a.confianza}`)}</span>` : '';
  let h = `<section class="tarjeta"><h3>${TH('ats.detectado')}</h3>
    <div class="ats-nombre">${esc(a.nombre)} ${tipo ? `<span class="pill">${tipo}</span>` : ''} ${conf} ${a.propio ? '<span class="pill">' + TH('ats.de_tu_lista') + '</span>' : ''}</div>`;
  if (oferta && (oferta.titulo || oferta.empresa))
    h += `<div class="oferta">${esc(oferta.titulo)}${oferta.empresa ? ` · ${esc(oferta.empresa)}` : ''}${oferta.ubicacion ? ` · ${esc(oferta.ubicacion)}` : ''}</div>`;
  if (a.portal && a.portal !== a.nombre) h += `<p>${TH('ats.publicada', { portal: a.portal })}</p>`;
  if (a.enlace) h += `<p>${TH('ats.enlace')} <a href="${esc(a.enlace)}" target="_blank" rel="noopener">${esc(a.enlace)}</a></p>`;
  if (a.evidencia && a.evidencia.length) h += `<h3>${TH('ats.evidencia')}</h3>${lista(a.evidencia)}`;
  if (a.tips) h += `<h3>${TH('ats.consejo')}</h3><p>${esc(a.tips)}</p>`;
  if (a.perfil) h += `<h3>${TH('ats.como_escribo')}</h3><p><b>${esc(a.perfil.nombre)}.</b> ${esc(a.perfil.resumen)}</p>
    <details><summary>${TH('ats.reglas')}</summary>${lista(a.perfil.reglas)}</details>
    <p class="ayuda">${esc(a.perfil.aviso_formato)}</p>`;
  for (const av of avisos || []) h += `<div class="aviso">${esc(av)}</div>`;
  if (a.tipo !== 'ats') h += recuadroAts(a);
  return h + '</section>';
}

// Idioma del aviso en la detección: avisa si el CV adaptado va a salir en otro idioma que tu CV
function bloqueIdioma(i) {
  if (!i || !i.aviso) return '';
  const idioma = T(`idioma_cv.${i.aviso}`);
  const texto = i.aviso === (i.fuente || 'es')
    ? TH('oferta.idioma_igual', { idioma })
    : TH('oferta.idioma_otro', { idioma });
  return `<section class="tarjeta"><h3>${TH('idioma.titulo')}</h3><p>${texto}</p></section>`;
}

// Cobertura de palabras del aviso. Sin CV adaptado (detectar): cuántas tiene tu CV maestro.
// Con CV adaptado: de las que tenés, cuántas quedaron.
function bloqueCobertura(c) {
  if (!c) return '';
  let h = '<section class="tarjeta"><h3>' + TH('cob.titulo') + '</h3>';
  if (!c.total) return h + '<p>' + TH('cob.ninguna') + '</p></section>';
  const chips = (arr, clase) => `<div class="chips">${arr.map(t => `<span class="chip ${clase}">${esc(t)}</span>`).join('')}</div>`;
  const tiene = c.terminos.filter(t => t.enFuente);
  if (c.quedaron === null) {
    h += `<div class="cob-cuenta">${TH('cob.cuenta', { a: c.tenes, b: c.total })}</div>
      <div class="barra-cob"><span style="width:${c.porcentaje}%"></span></div>`;
    if (tiene.length) h += `<h3>${TH('cob.tenes')}</h3>${chips(tiene.map(t => t.enAviso), 'si')}`;
    if (c.faltan.length) h += `<h3>${TH('cob.no_encontre')}</h3>${chips(c.faltan, '')}
      <p class="ayuda">${TH('cob.no_encontre_ayuda')}</p>`;
  } else {
    h += `<div class="cob-cuenta">${TH('cob.cuenta_adaptado', { a: c.quedaron, b: c.tenes })}</div>
      <div class="barra-cob"><span style="width:${c.porcentaje || 0}%"></span></div>`;
    const quedaron = tiene.filter(t => t.enAdaptado);
    if (quedaron.length) h += `<h3>${TH('cob.quedaron')}</h3>${chips(quedaron.map(t => t.enAviso), 'si')}`;
    if (c.perdidos.length) h += `<h3>${TH('cob.perdidas')}</h3>${chips(c.perdidos, 'perdida')}
      <p class="ayuda">${TH('cob.perdidas_ayuda')}</p>`;
    if (c.faltan.length) h += `<h3>${TH('cob.faltan')}</h3>${chips(c.faltan, '')}`;
  }
  return h + '</section>';
}

// ===================== Tema e idioma =====================
// "Automático" sigue a Windows en el tema y al navegador en el idioma. Los recuerda n8n en preferencias.json: en el sandbox no hay almacenamiento del navegador
$('tema').value = ['claro', 'oscuro'].includes(raiz.dataset.tema) ? raiz.dataset.tema : 'auto';
$('idioma-pagina').innerHTML = '<option value="auto" data-t="idioma.auto"></option>' + Object.keys(CATALOGOS).map(c => `<option value="${esc(c)}">${esc(CATALOGOS[c]._idioma || c)}</option>`).join('');
$('idioma-pagina').value = raiz.dataset.idioma in CATALOGOS ? raiz.dataset.idioma : 'auto';
async function guardarPreferencias() {
  const body = new FormData();
  body.append('tema', $('tema').value);
  body.append('idioma', $('idioma-pagina').value);
  let error = '';
  try {
    const j = await (await fetch(api('tema'), { method: 'POST', body })).json();
    if (!j.ok) error = j.message || T('error.desconocido');
  } catch { error = T('error.n8n'); }
  $('tema-estado').hidden = !error;
  $('tema-estado').textContent = error && T('tema.error', { motivo: error });
}
$('tema').addEventListener('change', () => { raiz.dataset.tema = $('tema').value; guardarPreferencias(); });
// Cambia en el momento, sin recargar: se vuelve a dibujar lo que arma el código y no se pierde lo que estabas escribiendo.
// Un resultado que ya estaba en pantalla queda como salió.
function redibujar() {
  ponerIdioma($('idioma-pagina').value);
  zonas.forEach(mostrar => mostrar());
  avisarArchivo();
  if (ed.cargado) { if (ed.version) dibujarVersion(); else dibujarEditor(); }
  misAts.cargado = false;
  mostrarSeccion(modo);
  if (enPanel) avisarIdioma();
}
$('idioma-pagina').addEventListener('change', () => { redibujar(); guardarPreferencias(); });
$('idioma-pagina').options[0].textContent = T('idioma.auto');
