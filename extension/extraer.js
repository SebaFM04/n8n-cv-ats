// Lee la oferta de la pestaña donde se tocó el ícono y devuelve { ok, url, puesto, empresa, texto, senales, revisar } o { ok: false, motivo }.
// Solo lee: no cambia la página, no hace clics ni pide nada a internet. Nunca devuelve la página entera, que con la sesión
// abierta puede traer datos personales. Lo prueba pruebas/probar_extension.js.
(() => {
  const MIN_TEXTO = 80;
  const MAX_TEXTO = 15000;
  const POSTULAR = /postul|aplic|apply|candidat|inscrib/i;
  const limpiar = s => String(s || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const linea = s => limpiar(s).replace(/\s+/g, ' ').slice(0, 120);
  const comparable = s => linea(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').trim();

  // URL con lo justo para volver a la oferta: sin seguimiento, sesiones ni datos de la cuenta
  const PARAMETROS = /^(id|jk|vjk|gh_jid|currentjobid|pid|rid|lang|(job|oferta|offer|vacante|vacancy|aviso|req|requisition|posting|position)[_-]?(id|req)?)$/i;
  const MARCAS = /^(gh_src|lever-source|lever-origin)$/i; // solo importa que estén
  function limpiarUrl(u, base) {
    let x;
    try { x = new URL(u, base); } catch { return ''; }
    if (!/^https?:$/.test(x.protocol)) return '';
    if (/(^|\.)linkedin\.com$/.test(x.hostname) && /^\d+$/.test(x.searchParams.get('currentJobId') || '')) return `https://www.linkedin.com/jobs/view/${x.searchParams.get('currentJobId')}`;
    const q = [...x.searchParams].flatMap(([k, v]) => (MARCAS.test(k) ? [`${k}=1`] : PARAMETROS.test(k) && /^[\w.-]{1,64}$/.test(v) ? [`${k}=${v}`] : []));
    return `${x.origin}${x.pathname}${q.length ? `?${q.join('&')}` : ''}`.slice(0, 500);
  }

  // Partes de la página que no son la oferta: menús, avisos, chats, datos de la cuenta y formularios
  const AFUERA = 'nav, aside, footer, form, dialog, script, style, noscript, template, svg, img, picture, video, audio, canvas, iframe, object, input, select, textarea, button, '
    + '[hidden], [aria-hidden="true"], [role=navigation], [role=search], [role=dialog], [role=alertdialog], [role=complementary], [role=contentinfo], [role=menu], [contenteditable=true]';
  const CUENTA = /(^|[\s_-])(user-?(menu|card|info|nav)|account|avatar|messag(e|es|ing)|notifications?|chat|recommend(ed|ations)?|similar(es)?|related)([\s_-]|$)/i;
  const BLOQUE = /^(address|article|blockquote|dd|div|dl|dt|figure|h[1-6]|header|hr|li|main|ol|p|pre|section|table|tr|ul)$/;
  function afuera(el, ventana) {
    if (el.matches(AFUERA) || CUENTA.test(`${el.getAttribute('class') || ''} ${el.id || ''}`)) return true;
    if (!ventana) return false;
    const e = ventana.getComputedStyle(el);
    return e.display === 'none' || e.visibility === 'hidden';
  }
  // Texto visible con saltos de línea. Entra en los componentes con shadow root abierto, que textContent no ve
  function textoDe(nodo, ventana) {
    if (nodo.nodeType === 3) return nodo.data.replace(/\s+/g, ' ');
    if (nodo.nodeType !== 1 && nodo.nodeType !== 11) return '';
    if (nodo.nodeType === 1) {
      const tag = nodo.localName;
      if (tag === 'br') return '\n';
      if (afuera(nodo, ventana)) return '';
      const hijos = tag === 'slot' && nodo.assignedNodes().length ? nodo.assignedNodes() : (nodo.shadowRoot || nodo).childNodes;
      const t = [...hijos].map(h => textoDe(h, ventana)).join('');
      return BLOQUE.test(tag) ? `\n${tag === 'li' && t.trim() ? '- ' : ''}${t}\n` : t;
    }
    return [...nodo.childNodes].map(h => textoDe(h, ventana)).join('');
  }
  const texto = (nodo, ventana) => limpiar(textoDe(nodo, ventana)).replace(/^- \n+/gm, '- ').slice(0, MAX_TEXTO);
  // La descripción de los datos estructurados viene como HTML: se lee en un documento aparte, donde nada se ejecuta ni se descarga
  const textoDeHtml = h => {
    const abrir = x => new DOMParser().parseFromString(String(x || ''), 'text/html').body;
    const b = abrir(h);
    return texto(!b.children.length && /<\w+[^>]*>/.test(b.textContent) ? abrir(b.textContent) : b);
  };

  function jobPostings(doc) {
    const out = [];
    const mirar = x => {
      if (Array.isArray(x)) return x.forEach(mirar);
      if (!x || typeof x !== 'object') return;
      if ([].concat(x['@type']).includes('JobPosting')) out.push(x);
      else if (x['@graph']) mirar(x['@graph']);
      else if (x.mainEntity) mirar(x.mainEntity);
    };
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) { try { mirar(JSON.parse(s.textContent)); } catch { /* mal armado: se ignora */ } }
    return out;
  }

  // El otro formato estándar: la oferta marcada en la misma página con itemprop (Get on Board, SmartRecruiters)
  function microdatos(doc, ventana) {
    const ofertas = doc.querySelectorAll('[itemtype*="schema.org/JobPosting"]');
    if (ofertas.length !== 1) return null;
    const de = (el, p) => (el ? [...el.querySelectorAll(`[itemprop~="${p}"]`)] : []);
    const valor = el => (el ? linea(el.getAttribute('content') || el.textContent) : '');
    const partes = ['description', 'responsibilities', 'qualifications', 'skills', 'incentives'].flatMap(p => de(ofertas[0], p));
    const t = limpiar(partes.filter(el => !partes.some(x => x !== el && x.contains(el))).map(el => texto(el, ventana)).join('\n\n')).slice(0, MAX_TEXTO);
    return t.length < 600 ? null : { puesto: valor(de(ofertas[0], 'title')[0]), empresa: valor(de(de(ofertas[0], 'hiringOrganization')[0], 'name')[0]), texto: t };
  }

  // Direcciones que delatan el ATS. De los botones de postulación va la URL limpia; del resto, sitio y ruta, sin parámetros
  function senalesDe(doc, base) {
    const out = [];
    const propio = new URL(base).hostname.replace(/^www\./, '');
    const sumar = (t, u, p) => {
      let x;
      try { x = new URL(u, base); } catch { return; }
      if (!/^https?:$/.test(x.protocol) || x.hostname.replace(/^www\./, '') === propio) return;
      const url = p ? limpiarUrl(x.href) : t === 'a' || t === 'url' ? `${x.origin}/` : `${x.origin}${x.pathname}`.slice(0, 300);
      if (url && !out.some(s => s.t === t && s.u === url)) out.push({ t, u: url, p: p ? 1 : 0 });
    };
    const enlaces = [...doc.querySelectorAll('a[href]')];
    const esPostular = a => POSTULAR.test(a.textContent) || POSTULAR.test(`${a.className} ${a.id} ${a.getAttribute('aria-label') || ''} ${a.title}`);
    enlaces.filter(esPostular).slice(0, 15).forEach(a => sumar('a', a.getAttribute('href'), true));
    doc.querySelectorAll('iframe').forEach(f => sumar('iframe', f.getAttribute('src') || f.getAttribute('data-src') || ''));
    doc.querySelectorAll('form[action]').forEach(f => sumar('form', f.getAttribute('action')));
    doc.querySelectorAll('script[src]').forEach(s => sumar('script', s.getAttribute('src')));
    doc.querySelectorAll('link[href]').forEach(l => sumar('link', l.getAttribute('href')));
    enlaces.forEach(a => sumar('a', a.getAttribute('href')));
    doc.querySelectorAll('img[src]').forEach(i => sumar('img', i.getAttribute('src')));
    // Del código de la página salen solo los nombres de los sitios
    for (const s of doc.querySelectorAll('script:not([src])')) {
      if (out.length > 150) break;
      for (const m of s.textContent.matchAll(/https?:\\?\/\\?\/([a-z0-9.-]+\.[a-z]{2,})/gi)) sumar('url', `https://${m[1]}/`);
    }
    return out.slice(0, 100);
  }

  // Bloque más chico que tiene el título y un texto largo. Si adentro hay muchos enlaces es una lista de ofertas: no se adivina
  function bloquePrincipal(doc, ventana) {
    const titulos = [...doc.querySelectorAll('h1')].filter(h => !afuera(h, ventana) && linea(h.textContent));
    if (titulos.length !== 1) return null;
    for (let el = titulos[0].parentElement; el && el !== doc.documentElement; el = el.parentElement) {
      const t = texto(el, ventana);
      if (t.length < 600) continue;
      const enlaces = [...el.querySelectorAll('a[href]')].filter(a => !a.closest(AFUERA)).map(a => linea(a.textContent)).filter(Boolean);
      if (enlaces.length > 12 && enlaces.join('').length > t.length * 0.15) return null;
      return { titulo: linea(titulos[0].textContent), texto: t };
    }
    return null;
  }

  function leerOferta(doc, direccion, seleccion) {
    const { hostname } = new URL(direccion);
    const url = limpiarUrl(direccion);
    const sel = limpiar(seleccion).slice(0, MAX_TEXTO);
    // LinkedIn no permite que las extensiones copien su contenido: ahí solo se usa el texto que la persona seleccionó
    if (/(^|\.)linkedin\.com$/.test(hostname))
      return sel.length >= MIN_TEXTO ? { ok: true, modo: 'seleccion', url, puesto: '', empresa: '', texto: sel, senales: [], revisar: false } : { ok: false, motivo: 'linkedin' };

    const ventana = doc.defaultView;
    const base = { ok: true, url, puesto: '', empresa: '', senales: senalesDe(doc, direccion), revisar: false };
    const visibles = [...doc.querySelectorAll('h1, h2')].map(h => comparable(h.textContent)).filter(Boolean).concat(comparable(doc.title));
    const seVe = p => { const t = comparable(p.title); return !!t && visibles.some(v => v.includes(t) || (v.length > 8 && t.includes(v))); };
    const postings = jobPostings(doc);
    const unico = postings.length === 1 && seVe(postings[0]) ? postings[0] : null;
    const org = unico && unico.hiringOrganization;
    const micro = unico ? null : microdatos(doc, ventana);
    const datos = micro ? { puesto: micro.puesto, empresa: micro.empresa } : unico ? { puesto: linea(textoDeHtml(unico.title)), empresa: linea(typeof org === 'string' ? org : org && org.name) } : {};

    if (sel.length >= MIN_TEXTO) return { ...base, ...datos, modo: 'seleccion', texto: sel };
    const descripcion = unico ? textoDeHtml(unico.description) : '';
    if (descripcion.length >= 600) return { ...base, ...datos, modo: 'datos', texto: descripcion };
    if (micro) return { ...base, ...datos, modo: 'datos', texto: micro.texto };

    // Indeed muestra la oferta al lado de la lista: solo el panel de la oferta
    if (/(^|\.)indeed\.com$/.test(hostname)) {
      const d = doc.querySelector('#jobDescriptionText');
      const t = d ? texto(d, ventana) : '';
      if (t.length < MIN_TEXTO) return { ok: false, motivo: 'dudosa' };
      const de = s => linea((doc.querySelector(s) || {}).textContent);
      return { ...base, modo: 'panel', puesto: de('[data-testid="jobsearch-JobInfoHeader-title"]').replace(/\s*-\s*job post$/i, ''), empresa: de('[data-testid="inlineHeader-companyName"]'), texto: t, revisar: true };
    }
    if (postings.length > 1) return { ok: false, motivo: 'dudosa' };
    const b = bloquePrincipal(doc, ventana);
    if (b) return { ...base, puesto: b.titulo, ...datos, modo: 'pagina', texto: b.texto, revisar: true };
    if (descripcion.length >= MIN_TEXTO) return { ...base, ...datos, modo: 'datos', texto: descripcion, revisar: true };
    return { ok: false, motivo: 'dudosa' };
  }

  // Las pruebas pasan otra página, dirección o selección; la extensión usa las de la pestaña
  const p = globalThis.__cvPrueba || {};
  return leerOferta(p.documento || document, p.url || location.href, p.seleccion !== undefined ? p.seleccion : String(getSelection() || ''));
})();
