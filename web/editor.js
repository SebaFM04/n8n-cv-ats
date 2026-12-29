// ===================== Editor del CV maestro =====================
const TIPOS = {
  experiencia: { nuevo: () => ({ empresa: '', puesto: '', desde: '', hasta: '', vinetas: [''] }) },
  proyectos: { nuevo: () => ({ nombre: '', contexto: '', tecnologias: '', vinetas: [''] }) },
  educacion: { nuevo: () => ({ institucion: '', titulo: '', fechas: '' }) },
  lista: { nuevo: () => ({ categoria: '', texto: '' }) },
  texto: { nuevo: () => '' },
  libre: {},
};
// Plantillas para "Agregar sección": títulos estándar que reconocen los ATS
const PLANTILLAS = { es: [
  ['PERFIL PROFESIONAL', 'texto'], ['EXPERIENCIA LABORAL', 'experiencia'], ['PROYECTOS', 'proyectos'], ['EDUCACIÓN', 'educacion'],
  ['HABILIDADES TÉCNICAS', 'lista'], ['CURSOS Y CERTIFICACIONES', 'lista'], ['IDIOMAS', 'lista'], ['VOLUNTARIADO', 'proyectos'], ['OTRA SECCIÓN', 'lista'],
], en: [
  ['PROFESSIONAL SUMMARY', 'texto'], ['WORK EXPERIENCE', 'experiencia'], ['PROJECTS', 'proyectos'], ['EDUCATION', 'educacion'],
  ['TECHNICAL SKILLS', 'lista'], ['COURSES AND CERTIFICATIONS', 'lista'], ['LANGUAGES', 'lista'], ['VOLUNTEERING', 'proyectos'], ['OTHER SECTION', 'lista'],
] };
// Van en el idioma del CV, no en el de la página
const plantillas = () => PLANTILLAS[ed.modelo.secciones.some(s => /EXPERIENCE|EDUCATION|SKILLS|SUMMARY|PROJECTS/i.test(s.titulo)) ? 'en' : 'es'];
const ed = { modelo: null, guardado: '', cargado: false, cargando: false, vista: 'formulario', ocupado: false };
const mdActual = () => ModeloCv.modeloAMd(ed.modelo);
const hayCambios = () => ed.cargado && mdActual() !== ed.guardado;

// ---------- Corregir un CV adaptado: usa el mismo editor, pero sobre una copia. El maestro queda guardado aparte en ed.maestro
function corregirVersion(j) {
  if (ed.ocupado || ed.cargando) return;
  if (!ed.version) ed.maestro = { modelo: ed.modelo, guardado: ed.guardado, cargado: ed.cargado, aviso: $('editor-aviso').innerHTML };
  ed.version = j;
  corrigiendo = true;
  ponerVista('formulario');
  ed.modelo = ModeloCv.mdAModelo(j.md);
  ed.guardado = mdActual();
  ed.cargado = true;
  irA('mi-cv');
  dibujarVersion();
  salida('mi-cv').querySelector('.resultado').hidden = true;
  window.scrollTo(0, 0);
}
function volverAlMaestro() {
  if (hayCambios() && !confirm(T('version.salir_confirmar'))) return;
  const m = ed.maestro;
  corrigiendo = false;
  mostrarSeccion('mi-cv');
  ponerVista('formulario');
  Object.assign(ed, { version: null, maestro: null, modelo: m.modelo, guardado: m.guardado, cargado: m.cargado });
  salida('mi-cv').querySelector('.resultado').hidden = true;
  salida('mi-cv').querySelector('.peligro').hidden = true;
  $('editor-aviso').innerHTML = m.aviso;
  if (m.cargado) dibujarEditor(); else abrirEditor();
}
// Dónde está en el formulario una línea del CV adaptado: { ruta, valor } para poder devolverle el texto original
function buscarLinea(c) {
  const m = ed.modelo;
  if (c.tipo === 'titular') return m.titular === c.adaptado ? { ruta: 'titular', valor: c.fuente } : null;
  for (const [i, s] of m.secciones.entries()) for (const [k, it] of (s.items || []).entries()) {
    const base = `secciones.${i}.items.${k}`;
    if (typeof it === 'string') { if (it === c.adaptado) return { ruta: base, valor: c.fuente }; continue; }
    if (it.vinetas) { const n = it.vinetas.indexOf(c.adaptado); if (n >= 0) return { ruta: `${base}.vinetas.${n}`, valor: c.fuente }; }
    if (c.tipo === 'b' && !it.categoria && it.texto === c.adaptado) return { ruta: `${base}.texto`, valor: c.fuente };
    if (c.tipo === 'kv' && it.categoria && `${it.categoria}: ${it.texto}` === c.adaptado) {
      const corte = c.fuente.indexOf(': ');
      return { ruta: base, valor: { categoria: c.fuente.slice(0, corte), texto: c.fuente.slice(corte + 2) } };
    }
  }
  return null;
}
function dibujarVersion() {
  const j = ed.version;
  const c = j.control;
  const reescritas = c.mismoIdioma ? c.cambios.map((x, n) => ({ ...x, n })).filter(x => x.estado === 'reescrita') : [];
  const rojas = c.alertas.filter(a => a.nivel === 'rojo');
  $('editor-aviso').innerHTML = `<div class="aviso">${j.oferta && j.oferta.titulo ? TH('version.aviso_puesto', { puesto: j.oferta.titulo }) : TH('version.aviso')}
      <button type="button" class="quitar" id="version-salir">${TH('version.volver')}</button></div>`
    + (rojas.length ? `<div class="peligro">${TH('version.rojas')}${lista(rojas.map(a => `${a.donde}: ${a.motivos.map(x => x.texto).join('. ')}`))}</div>` : '')
    + (reescritas.length ? `<details><summary>${TH('version.reescritas', { n: reescritas.length })}</summary>${reescritas.map(x =>
      `<div class="alerta neutra"><b>${esc(x.donde)}</b><p>${esc(x.adaptado)}</p><p class="ayuda">${TH('version.tu_cv', { texto: x.fuente })}</p>
       <button type="button" class="ed-mini" data-volver="${x.n}">${TH('version.original')}</button></div>`).join('')}</details>` : '');
  dibujarEditor();
}
$('editor-aviso').addEventListener('click', e => {
  if (e.target.id === 'version-salir') return volverAlMaestro();
  const n = e.target.dataset.volver;
  if (n === undefined || !ed.version) return;
  const lugar = buscarLinea(ed.version.control.cambios[n]);
  if (lugar) { escribirRuta(lugar.ruta, lugar.valor); if (ed.vista === 'markdown') $('markdown').value = mdActual(); dibujarEditor(); }
  e.target.disabled = true;
  e.target.textContent = T(lugar ? 'version.listo' : 'version.ya_cambiada');
});
document.addEventListener('click', e => { if (e.target.closest('[data-corregir]') && ultimo) corregirVersion(ultimo); });

async function regenerar() {
  const j = ed.version;
  const s = salida('mi-cv');
  s.querySelector('.peligro').hidden = true;
  const problemas = ModeloCv.problemas(ed.modelo, T);
  if (problemas.length) return mostrarError(T('version.completa', { problemas: problemas.join(' ') }), 'mi-cv');
  ed.ocupado = true;
  actualizarEstadoEditor();
  $('editor-estado').textContent = T('version.rehaciendo');
  try {
    const md = mdActual();
    const datos = new FormData();
    for (const [k, v] of Object.entries({ modo: 'regenerar', carpeta: j.carpeta, base: j.base, idioma: j.idioma.cv })) datos.append(k, v);
    datos.append('cv', new File([md], 'cv.md', { type: 'text/markdown' }));
    const r = await pedir(datos);
    j.md = md;
    ed.guardado = md;
    mostrarResultado(r, 'mi-cv');
  } catch (err) {
    mostrarError(T('version.error', { motivo: err.message }), 'mi-cv');
  } finally {
    ed.ocupado = false;
    actualizarEstadoEditor();
  }
}

async function abrirEditor() {
  if (ed.cargado || ed.cargando) return actualizarEstadoEditor();
  ed.cargando = true;
  $('editor-form').innerHTML = '<p class="ayuda">' + TH('editor.cargando') + '</p>';
  try {
    const r = await fetch(api('maestro'));
    const j = await r.json();
    if (!j.ok) throw new Error(j.message || T('error.cv'));
    ed.modelo = ModeloCv.mdAModelo(j.md);
    ed.guardado = j.existe ? mdActual() : '';
    ed.cargado = true;
    $('editor-aviso').innerHTML = j.existe && !j.ejemplo ? ''
      : '<div class="aviso">' + TH('editor.ejemplo') + '</div>';
    dibujarEditor();
  } catch (err) {
    $('editor-form').innerHTML = '';
    mostrarError(T('editor.error_abrir', { motivo: err.message, ayuda: ayudaError() }), 'mi-cv');
  } finally {
    ed.cargando = false;
  }
}

// Lee y escribe valores del modelo con rutas tipo "secciones.2.items.0.empresa"
function leerRuta(ruta) { return ruta.split('.').reduce((o, k) => (o == null ? o : o[k]), ed.modelo); }
function escribirRuta(ruta, valor) {
  const ks = ruta.split('.'); const ult = ks.pop();
  ks.reduce((o, k) => o[k], ed.modelo)[ult] = valor;
}

const campo = (ruta, etiqueta, ph = '', ancho = false) =>
  `<div class="ed-campo${ancho ? ' ancho' : ''}"><label>${esc(etiqueta)}</label><input type="text" data-ruta="${ruta}" value="${esc(leerRuta(ruta))}" placeholder="${esc(ph)}"></div>`;
const botones = (ruta, conMover = true) =>
  (conMover ? `<button type="button" class="ed-mini" data-accion="subir" data-ruta="${ruta}" title="${TH('editor.subir')}">↑</button><button type="button" class="ed-mini" data-accion="bajar" data-ruta="${ruta}" title="${TH('editor.bajar')}">↓</button>` : '')
  + `<button type="button" class="ed-mini borrar" data-accion="borrar" data-ruta="${ruta}" title="${TH('editor.borrar')}">✕</button>`;
const filaTexto = (ruta, ph, area = false) => `<div class="ed-fila">${area
  ? `<textarea data-ruta="${ruta}" placeholder="${esc(ph)}" rows="2">${esc(leerRuta(ruta))}</textarea>`
  : `<input type="text" data-ruta="${ruta}" value="${esc(leerRuta(ruta))}" placeholder="${esc(ph)}">`}${botones(ruta)}</div>`;

function dibujarVinetas(ruta) {
  const v = leerRuta(ruta) || [];
  return `<div class="ed-sub">${TH('editor.vinetas')}</div>`
    + v.map((_, k) => filaTexto(`${ruta}.${k}`, T('editor.vineta_ej'), true)).join('')
    + `<button type="button" class="ed-agregar" data-accion="agregar" data-ruta="${ruta}" data-que="vineta">${TH('editor.agregar_vineta')}</button>`;
}

function dibujarItems(s, i) {
  const base = `secciones.${i}.items`;
  const it = s.items || [];
  if (s.tipo === 'texto') return it.map((_, k) => filaTexto(`${base}.${k}`, T('editor.parrafo_ej'), true)).join('');
  if (s.tipo === 'lista') return it.map((_, k) => `<div class="ed-fila">
      <input type="text" class="cat" data-ruta="${base}.${k}.categoria" value="${esc(it[k].categoria)}" placeholder="${TH('editor.categoria_ej')}">
      <input type="text" data-ruta="${base}.${k}.texto" value="${esc(it[k].texto)}" placeholder="${TH('editor.lista_ej')}">${botones(`${base}.${k}`)}</div>`).join('');
  return it.map((_, k) => {
    const r = `${base}.${k}`;
    let h = `<div class="ed-entrada"><div class="ed-acciones-entrada">${botones(r)}</div><div class="ed-grilla">`;
    if (s.tipo === 'experiencia') h += campo(`${r}.empresa`, T('editor.empresa'), T('editor.empresa_ej')) + campo(`${r}.puesto`, T('editor.puesto'), T('editor.puesto_ej'))
      + campo(`${r}.desde`, T('editor.desde'), T('editor.fecha_ej')) + campo(`${r}.hasta`, T('editor.hasta'), T('editor.hasta_ej'));
    if (s.tipo === 'proyectos') h += campo(`${r}.nombre`, T('editor.nombre'), T('editor.nombre_ej')) + campo(`${r}.contexto`, T('editor.contexto'), T('editor.contexto_ej'))
      + campo(`${r}.tecnologias`, T('editor.tecnologias'), T('editor.tecnologias_ej'), true);
    if (s.tipo === 'educacion') h += campo(`${r}.institucion`, T('editor.institucion'), T('editor.institucion_ej')) + campo(`${r}.titulo`, T('editor.titulo'), T('editor.titulo_ej'))
      + campo(`${r}.fechas`, T('editor.fechas'), T('editor.fechas_ej'), true);
    h += '</div>';
    if (s.tipo !== 'educacion') h += dibujarVinetas(`${r}.vinetas`);
    return h + '</div>';
  }).join('');
}

function dibujarEditor() {
  const m = ed.modelo;
  let h = `<div class="ed-sec"><div class="ed-cab"><b>${TH('editor.datos')}</b></div><div class="ed-grilla">
      ${campo('nombre', T('editor.nombre_completo'), T('editor.nombre_completo_ej'), true)}
      ${campo('titular', T('editor.titular'), T('editor.titular_ej'), true)}</div>
      <div class="ed-sub">${TH('editor.contacto')}</div>
      ${m.contacto.map((c, k) => `<div class="ed-fila"><input type="text" data-ruta="contacto.${k}.texto" value="${esc(c.texto)}" placeholder="${TH('editor.contacto_ej')}">
        ${k ? `<label class="ed-junto" title="${TH('editor.contacto_junto_ayuda')}"><input type="checkbox" data-ruta="contacto.${k}.junto"${c.junto ? ' checked' : ''}> ${TH('editor.contacto_junto')}</label>` : ''}${botones(`contacto.${k}`)}</div>`).join('')}
      <button type="button" class="ed-agregar" data-accion="agregar" data-ruta="contacto">${TH('editor.agregar_contacto')}</button></div>`;
  m.secciones.forEach((s, i) => {
    h += `<div class="ed-sec"><div class="ed-cab">
        <input type="text" data-ruta="secciones.${i}.titulo" value="${esc(s.titulo)}" placeholder="${TH('editor.seccion_ej')}">
        <span class="ed-tipo">${TH(`tipo.${s.tipo}`)}</span>${botones(`secciones.${i}`)}</div>`;
    if (s.tipo === 'libre') {
      h += `<div class="aviso">${TH('editor.libre')}</div>
        <textarea data-ruta="secciones.${i}.md" rows="8" style="font-family:Consolas,monospace">${esc(s.md)}</textarea>`;
    } else {
      h += dibujarItems(s, i) + `<button type="button" class="ed-agregar" data-accion="agregar" data-ruta="secciones.${i}.items">${TH(`tipo.${s.tipo}.agregar`)}</button>`;
    }
    h += '</div>';
  });
  h += `<div class="ed-nueva"><select id="nueva-seccion">${plantillas().map(([t], k) => `<option value="${k}">${esc(t)}</option>`).join('')}</select>
      <button type="button" class="ed-agregar" data-accion="nueva-seccion">${TH('editor.agregar_seccion')}</button></div>`;
  if (!ed.version) h += `<div class="ed-sec"><div class="ed-cab"><b>${TH('editor.no_tengo')}</b></div>
      <p class="ayuda">${TH('editor.no_tengo_ayuda')}</p>
      ${m.noTengo.map((_, k) => filaTexto(`noTengo.${k}`, T('editor.no_tengo_ej'))).join('')}
      <button type="button" class="ed-agregar" data-accion="agregar" data-ruta="noTengo">${TH('editor.agregar')}</button></div>`;
  $('editor-form').innerHTML = h;
  actualizarEstadoEditor();
}

function actualizarEstadoEditor() {
  const cambios = hayCambios();
  $('editor-estado').innerHTML = !ed.cargado ? '' : cambios ? `<span class="sin-guardar">${TH(ed.version ? 'version.faltan' : 'editor.sin_guardar')}</span>` : TH(ed.version ? 'version.al_dia' : 'editor.todo_guardado');
  for (const id of ['editor-guardar', 'editor-pdf', 'editor-importar']) $(id).hidden = !!ed.version;
  $('editor-regenerar').hidden = !ed.version;
  $('editor-regenerar').disabled = !cambios || ed.ocupado;
  $('editor-guardar').disabled = $('editor-pdf').disabled = !ed.cargado || ed.ocupado;
  $('editor-importar').disabled = ed.ocupado || ed.cargando;
  $('editor-descartar').disabled = !cambios || ed.ocupado;
  const item = document.querySelector('.item[data-seccion="mi-cv"]');
  item.querySelector('.punto')?.remove();
  if (cambios) item.firstChild.after(Object.assign(document.createElement('span'), { className: 'punto', title: T('editor.sin_guardar') }));
}

$('editor-form').addEventListener('input', e => {
  const r = e.target.dataset.ruta;
  if (!r) return;
  escribirRuta(r, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
  actualizarEstadoEditor();
});
$('editor-form').addEventListener('click', e => {
  const b = e.target.closest('[data-accion]');
  if (!b) return;
  const accion = b.dataset.accion;
  if (accion === 'nueva-seccion') {
    const [titulo, tipo] = plantillas()[Number($('nueva-seccion').value)];
    ed.modelo.secciones.push({ titulo, tipo, items: [TIPOS[tipo].nuevo()] });
    dibujarEditor();
    $('editor-form').querySelectorAll('.ed-sec')[ed.modelo.secciones.length].scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const ruta = b.dataset.ruta;
  if (accion === 'agregar') {
    const arr = leerRuta(ruta);
    const sec = ruta.match(/^secciones\.(\d+)\.items$/);
    arr.push(ruta === 'contacto' ? { texto: '', junto: arr.length > 0 && arr[arr.length - 1].junto } : b.dataset.que === 'vineta' || ruta === 'noTengo' ? '' : TIPOS[ed.modelo.secciones[Number(sec[1])].tipo].nuevo());
  } else {
    const ks = ruta.split('.'); const k = Number(ks.pop()); const arr = leerRuta(ks.join('.'));
    if (accion === 'borrar') {
      const esSeccion = /^secciones\.\d+$/.test(ruta);
      if (esSeccion && !confirm(T('editor.borrar_seccion', { titulo: arr[k].titulo }))) return;
      arr.splice(k, 1);
    }
    if (accion === 'subir' && k > 0) [arr[k - 1], arr[k]] = [arr[k], arr[k - 1]];
    if (accion === 'bajar' && k < arr.length - 1) [arr[k + 1], arr[k]] = [arr[k], arr[k + 1]];
  }
  dibujarEditor();
});

// Pestañas Formulario / Markdown
function ponerVista(vista) {
  ed.vista = vista;
  document.querySelectorAll('.pestana').forEach(x => x.setAttribute('aria-selected', String(x.dataset.vista === vista)));
  $('editor-form').hidden = vista !== 'formulario';
  $('editor-md').hidden = vista !== 'markdown';
}
document.querySelectorAll('.pestana').forEach(p => p.addEventListener('click', () => {
  if (!ed.cargado || p.dataset.vista === ed.vista) return;
  if (p.dataset.vista === 'markdown') $('markdown').value = mdActual();
  else { ed.modelo = ModeloCv.mdAModelo($('markdown').value); dibujarEditor(); }
  ponerVista(p.dataset.vista);
}));
$('markdown').addEventListener('input', () => { ed.modelo = ModeloCv.mdAModelo($('markdown').value); actualizarEstadoEditor(); });

$('editor-descartar').addEventListener('click', () => {
  if (!confirm(T('editor.confirmar_descartar'))) return;
  if (ed.version) { ponerVista('formulario'); ed.modelo = ModeloCv.mdAModelo(ed.version.md); return dibujarVersion(); }
  ed.cargado = false;
  if (ed.vista === 'markdown') document.querySelector('.pestana[data-vista="formulario"]').click();
  abrirEditor();
});

async function guardarCv(conPdf) {
  if (ed.version) return; // nunca guardar una versión adaptada como CV maestro
  const s = salida('mi-cv');
  s.querySelector('.peligro').hidden = true;
  const problemas = ModeloCv.problemas(ed.modelo, T);
  if (problemas.length) return mostrarError(T('editor.completa', { problemas: problemas.join(' ') }), 'mi-cv');
  ed.ocupado = true;
  actualizarEstadoEditor();
  try {
    if (hayCambios() || !ed.guardado) {
      $('editor-estado').textContent = T('comun.guardando');
      const md = mdActual(); // mientras guarda se puede seguir escribiendo: eso queda sin guardar
      const datos = new FormData();
      datos.append('md', md);
      const r = await fetch(api('maestro'), { method: 'POST', body: datos });
      const j = await r.json().catch(() => ({ ok: false, message: T('error.http', { n: r.status }) }));
      if (!j.ok) throw new Error(j.message);
      ed.guardado = md;
      $('editor-aviso').innerHTML = `<div class="bien">${j.respaldo ? TH('editor.guardado_respaldo', { archivo: j.respaldo }) : TH('editor.guardado')}</div>`;
    }
    if (conPdf) {
      $('editor-estado').textContent = T('editor.generando');
      const datos = new FormData();
      datos.append('modo', 'convertir');
      mostrarResultado(await pedir(datos), 'mi-cv');
    }
  } catch (err) {
    mostrarError(T('editor.error_guardar', { motivo: err.message, ayuda: ayudaError() }), 'mi-cv');
  } finally {
    ed.ocupado = false;
    actualizarEstadoEditor();
  }
}
// Importar el CV desde otro formato (sin IA) y, si quedó desordenado, ordenarlo con Claude
function cargarEnEditor(md) {
  const nuevo = ModeloCv.mdAModelo(md);
  // Un PDF o un Word no traen la lista "Lo que NO tengo": se conserva la tuya
  if (!nuevo.noTengo.length && ed.modelo) nuevo.noTengo = ed.modelo.noTengo;
  ed.modelo = nuevo;
  if (ed.vista === 'markdown') $('markdown').value = mdActual();
  dibujarEditor();
}
$('editor-importar').addEventListener('click', () => {
  if (hayCambios() && !confirm(T('importar.confirmar'))) return;
  $('importar-archivo').click();
});
$('importar-archivo').addEventListener('change', async () => {
  const archivo = $('importar-archivo').files[0];
  $('importar-archivo').value = '';
  if (!archivo) return;
  salida('mi-cv').querySelector('.peligro').hidden = true;
  ed.ocupado = true;
  actualizarEstadoEditor();
  $('editor-estado').textContent = T('importar.leyendo', { archivo: archivo.name });
  try {
    const j = await importarArchivo(archivo);
    if (!ed.cargado) { ed.cargado = true; ed.guardado = ''; }
    ed.importado = { nombre: archivo.name, texto: j.texto };
    cargarEnEditor(j.md);
    const conIa = !esMarkdown(archivo);
    $('editor-aviso').innerHTML = `<div class="aviso">${TH('importar.listo', { archivo: archivo.name })}
      ${j.avisos.length ? lista(j.avisos) : ''}
      ${conIa ? `<p><button type="button" class="boton sec" id="editor-ordenar">${TH('importar.ordenar')}</button>
      <span class="ayuda">${TH(motorElegido() === 'api' ? 'importar.ordenar_api' : 'importar.ordenar_claude_code')}</span></p>` : ''}</div>`;
  } catch (err) {
    mostrarError(T('importar.error', { archivo: archivo.name, motivo: err.message }), 'mi-cv');
  } finally {
    ed.ocupado = false;
    actualizarEstadoEditor();
  }
});
$('editor-aviso').addEventListener('click', async e => {
  if (e.target.id !== 'editor-ordenar' || ed.ocupado || !ed.importado) return;
  const datos = new FormData();
  datos.append('modo', 'ordenar');
  datos.append('motor', motorElegido());
  datos.append('cv', new File([ed.importado.texto], 'cv_importado.txt', { type: 'text/plain' }));
  ed.ocupado = true;
  actualizarEstadoEditor();
  e.target.disabled = true;
  const inicio = Date.now();
  const reloj = setInterval(() => { $('editor-estado').textContent = `${T('importar.ordenando')} ${Math.round((Date.now() - inicio) / 1000)} s`; }, 500);
  try {
    const j = await pedir(datos);
    cargarEnEditor(j.md);
    mostrarResultado(j, 'mi-cv');
  } catch (err) {
    e.target.disabled = false;
    mostrarError(T('importar.error_ordenar', { motivo: err.message, ayuda: ayudaError() }), 'mi-cv');
  } finally {
    clearInterval(reloj);
    ed.ocupado = false;
    actualizarEstadoEditor();
  }
});
$('editor-regenerar').addEventListener('click', regenerar);
$('editor-guardar').addEventListener('click', () => guardarCv(false));
$('editor-pdf').addEventListener('click', () => guardarCv(true));
const cambiosMaestro = () => !!ed.maestro && ed.maestro.cargado && ModeloCv.modeloAMd(ed.maestro.modelo) !== ed.maestro.guardado;
window.addEventListener('beforeunload', e => { if (hayCambios() || cambiosMaestro()) { e.preventDefault(); e.returnValue = ''; } });

mostrarSeccion(location.hash.slice(1) || 'detectar');
