// ===================== Mis postulaciones =====================
let postus = [], estados = [];   // los estados posibles vienen con la lista (scripts/comunes.js)
const fechaCorta = f => new Date(`${f}T00:00:00Z`).toLocaleDateString(T.idioma, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const haceDias = d => (d === 0 ? T('postu.hoy') : d === 1 ? T('postu.ayer') : T('postu.dias', { n: d }));
async function pedirPostulaciones(cambio) {
  let opciones;
  if (cambio) {
    opciones = { method: 'POST', body: new FormData() };
    for (const [k, v] of Object.entries(cambio)) opciones.body.append(k, v);
  }
  const r = await fetch(api('postulaciones'), opciones);
  const j = await r.json().catch(() => ({ ok: false, message: T('error.http', { n: r.status }) }));
  if (!j.ok) throw new Error(j.message || T('error.lista'));
  return j;
}
async function abrirPostulaciones() {
  salida('postulaciones').querySelector('.peligro').hidden = true;
  try { dibujarPostulaciones(await pedirPostulaciones()); } catch (err) {
    $('postu-lista').innerHTML = '';
    mostrarError(T('postu.error_abrir', { motivo: err.message, ayuda: ayudaError() }), 'postulaciones');
  }
}
function dibujarPostulaciones(j) {
  postus = j.postulaciones;
  if (j.estados) estados = j.estados;
  $('postu-csv').hidden = !postus.length;
  const link = (p, n) => api(`archivo?carpeta=${encodeURIComponent(p.carpeta)}&nombre=${encodeURIComponent(n)}`);
  const cuando = p => esc(p.estado === 'enviada' ? T(p.sinRespuesta ? 'postu.sin_respuesta' : 'postu.enviada', { cuando: haceDias(p.dias) }) : p.enviada ? T('postu.enviada_el', { fecha: fechaCorta(p.enviada) }) : T('postu.generada_el', { fecha: fechaCorta(p.fecha) }));
  const cuenta = estados.map(e => [e, postus.filter(p => p.estado === e).length]).filter(([, n]) => n).map(([e, n]) => `${TH(`estado.${e}`)}: ${n}`).join(' · ');
  $('postu-lista').innerHTML = !postus.length
    ? '<p>' + TH('postu.ninguna') + '</p><p class="ayuda">' + TH('postu.ninguna_ayuda') + '</p>'
    : `<p class="ayuda">${cuenta}</p>` + (j.avisos || []).map(a => `<div class="aviso">${esc(a)}</div>`).join('') + postus.map(p => `<div class="postu"><div>
        <b>${esc(p.puesto || T('postu.sin_puesto'))}</b>${p.empresa ? ` · ${esc(p.empresa)}` : ''}
        <div class="ayuda">${p.sinRespuesta ? `<span class="pill media">${cuando(p)}</span>` : cuando(p)}${p.ats ? ` · ${esc(p.ats)}` : ''}</div>
        <div class="postu-links">${p.cv ? `<a href="${link(p, p.cv)}&ver=1" target="_blank" rel="noopener">${TH('postu.ver_cv')}</a>` : ''}${p.aviso ? `<a href="${link(p, 'aviso.txt')}&ver=1" target="_blank" rel="noopener">${TH('postu.ver_aviso')}</a>` : ''}${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${TH('postu.ver_oferta')}</a>` : ''}</div></div>
        <select data-postu="${esc(p.carpeta)}" aria-label="${TH('postu.estado_de', { puesto: p.puesto || p.carpeta })}">${estados.map(e => `<option value="${e}"${e === p.estado ? ' selected' : ''}>${TH(`estado.${e}`)}</option>`).join('')}</select></div>`).join('');
}
$('postu-lista').addEventListener('change', async e => {
  const carpeta = e.target.dataset.postu;
  if (!carpeta) return;
  salida('postulaciones').querySelector('.peligro').hidden = true;
  $('postu-estado').textContent = T('comun.guardando');
  try { dibujarPostulaciones(await pedirPostulaciones({ carpeta, estado: e.target.value })); $('postu-estado').textContent = T('comun.guardado'); } catch (err) {
    $('postu-estado').textContent = '';
    dibujarPostulaciones({ postulaciones: postus }); // el selector vuelve al estado que sigue guardado
    mostrarError(T('postu.error_estado', { motivo: err.message }), 'postulaciones');
  }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-enviada]');
  if (!b) return;
  b.disabled = true;
  try { await pedirPostulaciones({ carpeta: b.dataset.enviada, estado: 'enviada' }); b.textContent = T('postu.anotada'); } catch (err) {
    b.disabled = false;
    mostrarError(T('postu.error_anotar', { motivo: err.message }), 'adaptar');
    salida('adaptar').querySelector('.resultado').hidden = false;
  }
});
// CSV para Excel en español (punto y coma y BOM). El texto viene de páginas ajenas: si empieza como fórmula, va con apóstrofo
function postulacionesACsv(lista) {
  const celda = v => { const s = String(v ?? '').replace(/\s+/g, ' '); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const filas = lista.map(p => [p.puesto, p.empresa, T(`estado.${p.estado}`), fechaCorta(p.fecha), p.enviada ? fechaCorta(p.enviada) : '', p.ats, p.url]);
  return '\ufeff' + [[...['puesto', 'empresa', 'estado', 'generada', 'enviada'].map(k => T(`csv.${k}`)), 'ATS', 'URL'], ...filas].map(f => f.map(celda).join(';')).join('\r\n') + '\r\n';
}
$('postu-csv').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([postulacionesACsv(postus)], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: T('postu.csv_nombre') }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
