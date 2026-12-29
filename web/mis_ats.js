// ===================== Lista propia de ATS =====================
const REPO = 'SebaFM04/n8n-cv-ats';
// Recuadro "¿Sabés qué ATS es?" debajo de una detección sin ATS: dominios sospechosos de la oferta para elegir
function recuadroAts(a) {
  const cands = a.candidatos || [];
  const id = 'cand-' + Math.random().toString(36).slice(2, 8);
  return `<div class="recuadro-ats editor" data-recuadro data-candidatos="${esc(JSON.stringify(cands))}">
    <h3>${TH('mis_ats.sabes')}</h3>
    <p class="ayuda">${TH(cands.length ? 'mis_ats.candidatos' : 'mis_ats.sin_candidatos')}</p>
    ${cands.length ? `<div class="chips" style="margin-bottom:10px">${cands.map(c => `<button type="button" class="chip" data-candidato="${esc(c.dominio)}">${esc(c.dominio)} <span class="ayuda">(${esc(c.donde)})</span></button>`).join('')}</div>` : ''}
    <div class="ed-grilla">
      <div class="ed-campo"><label>${TH('mis_ats.dominio')}</label><input type="text" data-campo="dominio" list="${id}" value="${esc(cands[0] ? cands[0].dominio : '')}" placeholder="${TH('mis_ats.dominio_ej2')}">
        <datalist id="${id}">${cands.map(c => `<option value="${esc(c.dominio)}">${esc(c.donde)}</option>`).join('')}</datalist></div>
      <div class="ed-campo"><label>${TH('mis_ats.nombre')}</label><input type="text" data-campo="nombre" placeholder="${TH('mis_ats.nombre_ej')}"></div>
    </div>
    <div class="acciones"><button type="button" class="boton" data-ats-guardar>${TH('mis_ats.guardar')}</button>
      <a class="boton sec" data-ats-proponer target="_blank" rel="noopener" href="#">${TH('mis_ats.proponer')}</a>
      <span class="estado" data-ats-estado aria-live="polite"></span></div>
    <p class="ayuda">${TH('mis_ats.proponer_ayuda2')}</p>
  </div>`;
}

const campoRecuadro = (r, c) => { const el = r.querySelector(`[data-campo="${c}"]`); return el ? el.value.trim() : ''; };
// Pedido para GitHub: solo nombre, dominio y dónde se vio (las URL de ofertas pueden llevar códigos personales)
function enlacePropuesta(r) {
  const nombre = campoRecuadro(r, 'nombre'), dominio = campoRecuadro(r, 'dominio').replace(/^https?:\/\//i, '').split(/[/?#]/)[0];
  let cands = [];
  try { cands = JSON.parse(r.dataset.candidatos || '[]'); } catch { /* sin candidatos */ }
  const donde = (cands.find(c => c.dominio === dominio) || {}).donde || '';
  const cuerpo = [T('propuesta.intro'), '', `- ${T('propuesta.nombre', { nombre })}`, `- ${T('propuesta.dominio', { dominio })}`, ...(donde ? [`- ${T('propuesta.donde', { donde })}`] : []), '', T('propuesta.pie')].join('\n');
  return `https://github.com/${REPO}/issues/new?title=${encodeURIComponent(T('propuesta.titulo', { nombre, dominio }))}&body=${encodeURIComponent(cuerpo)}`;
}
function actualizarPropuesta(r) {
  const a = r.querySelector('[data-ats-proponer]');
  if (a) a.href = enlacePropuesta(r);
}

async function pedirAts(datos) {
  const f = new FormData();
  for (const [k, v] of Object.entries(datos)) f.append(k, v);
  const r = await fetch(api('ats'), { method: 'POST', body: f });
  const j = await r.json().catch(() => ({ ok: false, message: T('error.http', { n: r.status }) }));
  if (!j.ok) throw new Error(j.message);
  return j;
}

document.addEventListener('click', async e => {
  const cand = e.target.closest('[data-candidato]');
  if (cand) {
    const r = cand.closest('[data-recuadro]');
    r.querySelector('[data-campo="dominio"]').value = cand.dataset.candidato;
    actualizarPropuesta(r);
    return;
  }
  const prop = e.target.closest('[data-ats-proponer]');
  if (prop) {
    const r = prop.closest('[data-recuadro]');
    if (!campoRecuadro(r, 'nombre') || !campoRecuadro(r, 'dominio')) {
      e.preventDefault();
      r.querySelector('[data-ats-estado]').textContent = T('mis_ats.completa');
    } else prop.href = enlacePropuesta(r);
    return;
  }
  const guardar = e.target.closest('[data-ats-guardar]');
  if (guardar) {
    const r = guardar.closest('[data-recuadro]');
    const estado = r.querySelector('[data-ats-estado]');
    if (!campoRecuadro(r, 'nombre') || !campoRecuadro(r, 'dominio')) { estado.textContent = T('mis_ats.completa'); return; }
    guardar.disabled = true;
    estado.textContent = T('comun.guardando');
    try {
      const j = await pedirAts({ accion: 'agregar', nombre: campoRecuadro(r, 'nombre'), dominio: campoRecuadro(r, 'dominio'), tips: campoRecuadro(r, 'tips'), perfil: campoRecuadro(r, 'perfil') || 'estandar' });
      estado.textContent = j.mensaje;
      misAts.cargado = false;
      if (r.closest('#mis-ats')) { r.querySelectorAll('input[data-campo], textarea[data-campo]').forEach(x => { x.value = ''; }); $('ats-perfil').value = 'estandar'; abrirMisAts(); }
    } catch (err) {
      estado.textContent = T('mis_ats.error_guardar', { motivo: err.message });
    } finally {
      guardar.disabled = false;
    }
    return;
  }
  const borrar = e.target.closest('[data-ats-borrar]');
  if (borrar) {
    if (!confirm(T('mis_ats.confirmar', { nombre: borrar.dataset.atsBorrar }))) return;
    try {
      await pedirAts({ accion: 'borrar', nombre: borrar.dataset.atsBorrar });
      misAts.cargado = false;
      abrirMisAts();
    } catch (err) {
      mostrarError(T('mis_ats.error_sacar', { motivo: err.message }), 'mis-ats');
    }
  }
});
document.addEventListener('input', e => { const r = e.target.closest('[data-recuadro]'); if (r) actualizarPropuesta(r); });

const misAts = { cargado: false };
function dibujarMisAts(j) {
  $('ats-aviso').innerHTML = j.aviso ? `<div class="aviso">${esc(j.aviso)}</div>` : '';
  $('ats-lista').innerHTML = j.propios.length
    ? j.propios.map(a => `<div class="ats-propio"><div><b>${esc(a.nombre)}</b> <span class="dom">${esc(a.dominios.join(', '))}</span>
        <div class="ayuda">${esc((j.perfiles || []).find(p => p.id === a.perfil)?.nombre || T('mis_ats.estandar'))}</div>
        ${a.tips ? `<div class="ayuda">${esc(a.tips)}</div>` : ''}</div>
        <button type="button" class="ed-mini borrar" data-ats-borrar="${esc(a.nombre)}" title="${TH('mis_ats.sacar')}">✕</button></div>`).join('')
    : '<p class="ayuda">' + TH('mis_ats.vacia') + '</p>';
  const elegido = $('ats-perfil').value;
  if (j.perfiles) $('ats-perfil').innerHTML = j.perfiles.map(p => `<option value="${esc(p.id)}" title="${esc(p.resumen)}">${esc(p.id === 'estandar' ? T('mis_ats.perfil_no_se') : p.nombre)}</option>`).join('');
  $('ats-perfil').value = elegido || 'estandar';
  $('ats-conocidos-titulo').textContent = T('mis_ats.conocidos', { n: j.conocidos.length });
  $('ats-conocidos').innerHTML = j.conocidos.map(n => `<span class="chip">${esc(n)}</span>`).join('');
}
async function abrirMisAts() {
  const r = document.querySelector('#mis-ats [data-recuadro]');
  actualizarPropuesta(r);
  if (misAts.cargado) return;
  try {
    const resp = await fetch(api('ats'));
    const j = await resp.json();
    if (!j.ok) throw new Error(j.message || T('error.lista'));
    misAts.cargado = true;
    dibujarMisAts(j);
  } catch (err) {
    $('ats-lista').innerHTML = '';
    mostrarError(T('mis_ats.error_abrir', { motivo: err.message, ayuda: ayudaError() }), 'mis-ats');
  }
}
