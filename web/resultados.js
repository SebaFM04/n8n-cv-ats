function bloqueArchivos(j) {
  const a = j.archivos;
  const link = n => api(`archivo?carpeta=${encodeURIComponent(j.carpeta)}&nombre=${encodeURIComponent(n)}${j.version ? `&v=${j.version}` : ''}`);
  const boton = (n, texto, sec, titulo) => (n ? `<a class="boton${sec ? ' sec' : ''}" href="${link(n)}" title="${esc(titulo)}">${texto}</a>` : '');
  const paginas = a.paginas || [];
  const vista = paginas.length ? `<section class="tarjeta"><h3>${TH('archivos.vista')}</h3>
    <div class="vista-barra">
      <button type="button" class="boton sec" data-zoom="ancho">${TH('archivos.ancho')}</button>
      <button type="button" class="boton sec" data-zoom="real">${TH('archivos.real')}</button>
      <a class="boton sec" href="${link(a.pdf)}&ver=1" target="_blank" rel="noopener">${TH('archivos.abrir')}</a>
      <span class="ayuda">${TH('archivos.paginas', { n: paginas.length })}</span>
    </div>
    <div class="vista-previa">${paginas.map((p, k) => `<img src="${link(p)}" alt="${TH('archivos.pagina', { n: k + 1 })}" loading="lazy">`).join('')}</div>
  </section>` : '';
  return vista + `<section class="tarjeta"><h3>${TH('archivos.titulo')}</h3>
    <div class="descargas">
      ${boton(a.pdf, 'PDF', false, T('archivos.pdf'))}
      ${boton(a.docx, 'DOCX', false, T('archivos.docx'))}
      ${boton(a.tex, 'TeX', true, T('archivos.tex'))}
      ${boton(a.txt, 'TXT', true, T('archivos.txt'))}
      ${boton(a.md, 'MD', true, T('archivos.md'))}
      ${boton(a.informe, TH('archivos.informe_boton'), true, T('archivos.informe'))}
    </div>
    <div class="ruta">${TH('archivos.guardados', { carpeta: j.carpetaVisible })}</div>
    ${j.informe ? `<details><summary>${TH('archivos.ver_informe')}</summary><pre>${esc(j.informe)}</pre></details>` : ''}
  </section>`;
}
// Zoom de la vista previa (los resultados se dibujan después, por eso se escucha en el documento)
document.addEventListener('click', e => {
  const b = e.target.closest('[data-zoom]');
  if (b) b.closest('.tarjeta').querySelector('.vista-previa').classList.toggle('real', b.dataset.zoom === 'real');
});

// Control anti-invento (scripts/validador.js): lo rojo abierto con el texto de tu CV al lado; lo dudoso y lo corregido, plegado
function bloqueControl(j) {
  const c = j.control;
  if (!c) return '';
  const alerta = a => `<div class="alerta ${a.nivel}"><b>${esc(a.donde)}</b>${lista(a.motivos.map(m => m.texto))}
    <details><summary>${TH('control.comparar')}</summary><div class="lado"><div><span>${TH('control.quedo')}</span><pre>${esc(a.texto)}</pre></div><div><span>${TH('control.tu_cv')}</span><pre>${esc(a.fuente || T('control.sin_parecido'))}</pre></div></div></details></div>`;
  const omitido = o => `<div class="alerta ${o.nivel}">${TH('control.omitido', { tipo: o.tipo, texto: o.texto })}</div>`;
  const de = nivel => c.alertas.filter(a => a.nivel === nivel).map(alerta).join('') + c.omitidos.filter(o => o.nivel === nivel).map(omitido).join('');
  const arreglos = c.corregidos.map(x => `<li>${TH('control.corregido', { entrada: x.entrada, campo: x.campo.toLowerCase(), habia: x.habia, quedo: x.quedo })}</li>`)
    .concat(c.sacados.map(x => `<li>${TH('control.sacado', { tipo: x.tipo })}<pre>${esc(x.texto)}</pre></li>`));
  return (c.rojas ? `<div class="peligro">${TH('control.rojas', { n: c.rojas })}</div>${de('rojo')}`
      : '<div class="bien">' + TH('control.bien') + '</div>')
    + (arreglos.length ? `<details${c.sacados.length ? ' open' : ''}><summary>${TH('control.corregi', { n: arreglos.length })}</summary><ul>${arreglos.join('')}</ul></details>` : '')
    + (c.amarillas ? `<details><summary>${TH('control.mirar', { n: c.amarillas })}</summary>${de('amarillo')}</details>` : '')
    + '<p class="ayuda">' + TH('control.ayuda') + '</p>';
}

// Qué cambió, línea por línea. Lo igual solo se cuenta; lo que no se parece a nada de tu CV queda abierto.
function bloqueCambios(j) {
  const c = j.control;
  if (!c || !c.cambios) return '';
  const de = estado => c.cambios.filter(x => x.estado === estado);
  const [iguales, reescritas, nuevas, omitidas] = ['igual', 'reescrita', 'nueva', 'omitida'].map(de);
  const par = x => `<div class="alerta neutra"><b>${esc(x.donde)}</b><div class="lado"><div><span>${TH('control.tu_cv')}</span><p>${esc(x.fuente)}</p></div><div><span>${TH('control.quedo')}</span><p>${esc(x.adaptado)}</p></div></div></div>`;
  const cuenta = c.mismoIdioma
    ? [['iguales', iguales], ['reescritas', reescritas], ['nuevas', nuevas], ['omitidas', omitidas]].filter(([k, x]) => x.length || k === 'iguales' || k === 'reescritas').map(([k, x]) => TH(`cambios.${k}`, { n: x.length })).join(', ')
    : TH('cambios.traducidas', { n: iguales.length + reescritas.length });
  return `<section class="tarjeta"><h3>${TH('cambios.titulo')}</h3><p>${cuenta}.</p>
    ${nuevas.length ? `<details open><summary>${TH('cambios.titulo_nuevas', { n: nuevas.length })}</summary><p class="ayuda">${TH('cambios.ayuda_nuevas')}</p>${nuevas.map(x => `<div class="alerta"><b>${esc(x.donde)}</b><p>${esc(x.adaptado)}</p></div>`).join('')}</details>` : ''}
    ${reescritas.length ? `<details><summary>${TH(c.mismoIdioma ? 'cambios.ver_reescritas' : 'cambios.ver_comparar', { n: reescritas.length })}</summary>${reescritas.map(par).join('')}</details>` : ''}
    ${omitidas.length ? `<details><summary>${TH('cambios.ver_omitidas', { n: omitidas.length })}</summary>${lista(omitidas.map(x => `${x.donde}: ${x.fuente}`))}</details>` : ''}
    <div class="acciones"><button type="button" class="boton sec" data-corregir>${TH('cambios.corregir')}</button>
    <span class="ayuda">${TH('cambios.corregir_ayuda')}</span></div></section>`;
}

let ultimo = null; // última respuesta con un CV que se puede corregir
function mostrarResultado(j, m = modo) {
  let h = '';
  if (j.control && j.md) ultimo = j;
  if (j.modo === 'detectar') {
    h = bloqueOrdenes(j.ordenes) + bloqueAts(j.ats, j.oferta, j.avisos) + bloqueIdioma(j.idioma) + bloqueCobertura(j.cobertura);
  } else if (j.modo === 'traducir') {
    h += `<section class="tarjeta"><h3>${TH('res.traducido')}</h3><p>${TH('res.traducido_a', { idioma: T(`idioma_cv.${j.idioma.cv}`) })}</p>`;
    h += bloqueControl(j);
    if (j.cambios.length) h += `<h3>${TH('res.decisiones')}</h3>${lista(j.cambios)}`;
    if (j.consejos.length) h += `<h3>${TH('res.consejos')}</h3>${lista(j.consejos)}`;
    h += '</section>' + bloqueCambios(j) + bloqueArchivos(j);
  } else if (j.modo === 'regenerar') {
    h += '<section class="tarjeta"><h3>' + TH('res.corregida') + '</h3><div class="bien">' + TH('res.corregida_bien') + '</div></section>' + bloqueArchivos(j);
  } else if (j.modo === 'ordenar') {
    h += `<section class="tarjeta"><h3>${TH('res.ordenado')}</h3><p>${TH('res.ordenado_ayuda')}</p>`;
    h += j.sospechosos.length
      ? `<div class="peligro">${TH('res.ajenos')}${lista(j.sospechosos)}</div>`
      : '<div class="bien">' + TH('res.sin_ajenos') + '</div>';
    h += j.perdidas.length
      ? `<div class="aviso">${TH('res.perdidas')}${lista(j.perdidas)}</div>`
      : '<div class="bien">' + TH('res.sin_perdidas') + '</div>';
    if (j.cambios.length) h += `<h3>${TH('res.para_revisar')}</h3>${lista(j.cambios)}`;
    if (j.consejos.length) h += `<h3>${TH('res.consejos')}</h3>${lista(j.consejos)}`;
    h += '</section>' + bloqueArchivos(j);
  } else if (j.modo === 'adaptar') {
    h += `<section class="tarjeta"><h3>${TH('res.revisar')}</h3>${j.idioma ? `<p>${TH(j.idioma.elegido === 'auto' ? 'res.idioma_aviso' : 'res.idioma', { idioma: T(`idioma_cv.${j.idioma.cv}`) })}</p>` : ''}` + bloqueOrdenes(j.ordenes) + bloqueControl(j);
    if (j.cubiertas.length) h += `<h3>${TH('res.cubiertas')}</h3><div class="chips">${j.cubiertas.map(c => `<span class="chip si">${esc(c)}</span>`).join('')}</div>`;
    if (j.faltantes.length) h += `<h3>${TH('res.faltantes')}</h3><div class="chips">${j.faltantes.map(c => `<span class="chip">${esc(c)}</span>`).join('')}</div>`;
    if (j.consejos.length) h += `<h3>${TH('res.consejos')}</h3>${lista(j.consejos)}`;
    h += '</section>';
    h += bloqueCambios(j);
    h += bloqueArchivos(j);
    h += `<section class="tarjeta"><h3>${TH('res.mandaste')}</h3><div class="acciones" style="margin-top:0"><button type="button" class="boton sec" data-enviada="${esc(j.carpeta)}">${TH('res.ya_mande')}</button>
      <span class="ayuda">${TH('res.mandaste_ayuda')}</span></div></section>`;
    h += bloqueCobertura(j.cobertura);
    h += bloqueAts(j.ats, j.oferta, j.avisos);
  } else {
    h += `<section class="tarjeta"><h3>${TH('res.convertido')}</h3><p>${TH('res.convertido_ayuda', { nombre: j.nombre })}</p>
      <div class="chips">${j.secciones.map(s => `<span class="chip">${esc(s.titulo)} (${s.elementos})</span>`).join('')}</div></section>`;
    h += bloqueArchivos(j);
  }
  const s = salida(m);
  s.querySelector('.peligro').hidden = true;
  s.querySelector('.resultado').innerHTML = h;
  s.querySelector('.resultado').hidden = false;
  if (modo === m) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
