// Modelo del editor "Mi CV": pasa el CV en Markdown a datos para el formulario y de vuelta.
// Qué es fecha, negrita o contacto sale de scripts/comunes.js, igual que en md_parser.js. Las entradas y las categorías se reconocen igual que ahí.
// Si una sección tiene algo que su tipo no entiende, queda como texto libre para no perder nada.
const ModeloCv = (() => {
  const RE_TIPO = [
    ['experiencia', /EXPERIENCIA|EXPERIENCE|TRABAJO|EMPLEO/i],
    ['educacion', /EDUCACI|EDUCATION|FORMACI[OÓ]N ACAD/i],
    ['proyectos', /PROYECT|PROJECT/i],
    ['texto', /PERFIL|RESUMEN|SUMMARY|PROFILE|SOBRE M[IÍ]|OBJETIVO|ACERCA/i],
  ];
  const sinNegrita = s => s.trim().replace(/^\*\*([^*]+)\*\*:?$/, '$1').trim();
  const sinItalica = s => s.trim().replace(/^\*([^*]+)\*$/, '$1').replace(/^_([^_]+)_$/, '$1').trim();
  const partir = s => s.split(/\s+\|\s+/);
  const esEncabezado = t => /^\*\*[^*]+\*\*/.test(t) && (t.includes(' | ') || esNegrita(t));
  const vineta = t => { const m = t.match(/^[-*+]\s+(.*)$/); return m ? m[1] : null; };
  const RE_KV = [/^\*\*([^*]+?):\*\*\s*(.+)$/, /^\*\*([^*]+?)\*\*:\s*(.+)$/];
  const tipoPorTitulo = t => (RE_TIPO.find(([, re]) => re.test(t)) || ['lista'])[0];
  const blancoFinal = ls => { const r = [...ls]; while (r.length && !r[r.length - 1].trim()) r.pop(); while (r.length && !r[0].trim()) r.shift(); return r; };

  // Entradas con encabezado (**Empresa** | Puesto | *fechas* o **Proyecto** | *Contexto* | Tecnologías) y viñetas.
  // El encabezado puede venir como título (### ...), igual que en md_parser
  function leerEntradas(lineas, armar) {
    const items = [];
    let actual = null;
    for (const l of lineas) {
      const t = l.trim();
      if (!t) continue;
      const titulo = t.match(/^###\s+(.*)$/);
      if (titulo || esEncabezado(t)) {
        const it = armar(titulo ? titulo[1] : t);
        if (!it) return null;
        actual = { ...it, vinetas: [] };
        items.push(actual);
        continue;
      }
      const v = vineta(t);
      if (v === null || !actual) return null;
      actual.vinetas.push(v);
    }
    return items;
  }
  function armarTrabajo(t) {
    const partes = partir(t);
    const fechas = fechasDe(partes, true);
    const resto = partes.filter(p => !fechas.includes(p));
    const negritas = resto.filter(esNegrita);
    if (negritas.length !== 1 || fechas.length > 1) return null;
    const rango = fechas.length ? sinItalica(fechas[0]) : '';
    const r = rango.split(/\s+[-–—]\s+/);
    return {
      empresa: sinNegrita(negritas[0]),
      puesto: resto.filter(p => !esNegrita(p)).join(' | '),
      desde: r.length === 2 ? r[0] : rango,
      hasta: r.length === 2 ? r[1] : '',
    };
  }
  function armarProyecto(t) {
    const partes = partir(t);
    const fechas = fechasDe(partes, false);
    const resto = partes.filter(p => !fechas.includes(p));
    const negritas = resto.filter(esNegrita);
    // Con ### el nombre puede venir sin negrita: es lo primero que no está en cursiva
    const nombre = negritas.length ? negritas[0] : resto.find(p => !esItalica(p));
    if (negritas.length > 1 || !nombre || resto.find(p => !esItalica(p)) !== nombre || /\*/.test(sinNegrita(nombre))) return null;
    const otros = resto.filter(p => p !== nombre);
    return {
      nombre: sinNegrita(nombre),
      contexto: [...otros.filter(esItalica), ...fechas].map(sinItalica).join(' | '),
      tecnologias: otros.filter(p => !esItalica(p)).join(' | '),
    };
  }
  function leerEducacion(lineas) {
    const items = [];
    for (const l of lineas) {
      const t = l.trim();
      if (!t) continue;
      const v = vineta(t);
      if (v === null || !v.includes(' | ')) return null;
      const partes = partir(v);
      const inst = partes.filter(esNegrita);
      const fechas = fechasDeEstudio(partes);
      if (inst.length !== 1 || fechas.length > 1) return null;   // la institución puede ir antes o después del título
      items.push({
        institucion: sinNegrita(inst[0]),
        titulo: partes.filter(p => !esNegrita(p) && !fechas.includes(p)).join(' | '),
        fechas: fechas.length ? sinItalica(fechas[0]) : '',
      });
    }
    return items;
  }
  function leerLista(lineas) {
    const items = [];
    for (const l of lineas) {
      const t = l.trim();
      if (!t) continue;
      const v = vineta(t);
      if (v === null) return null;
      const kv = RE_KV.map(re => v.match(re)).find(Boolean);
      items.push(kv ? { categoria: kv[1].trim(), texto: kv[2].trim() } : { categoria: '', texto: v });
    }
    return items;
  }
  function leerTexto(lineas) {
    const parrafos = [];
    let actual = [];
    for (const l of lineas) {
      const t = l.trim();
      if (!t) { if (actual.length) parrafos.push(actual.join('\n')); actual = []; continue; }
      if (vineta(t) !== null || esEncabezado(t) || /^#{3,}\s/.test(t)) return null;
      actual.push(t);
    }
    if (actual.length) parrafos.push(actual.join('\n'));
    return parrafos;
  }

  function leerSeccion(titulo, lineas) {
    const intentos = {
      experiencia: () => leerEntradas(lineas, armarTrabajo),
      proyectos: () => leerEntradas(lineas, armarProyecto),
      educacion: () => leerEducacion(lineas),
      texto: () => leerTexto(lineas),
      lista: () => leerLista(lineas),
    };
    const tipo = tipoPorTitulo(titulo);
    // Las secciones de experiencia y educación tienen reglas propias en md_parser: no se prueban otros tipos
    const orden = tipo === 'experiencia' || tipo === 'educacion' ? [tipo]
      : tipo === 'lista' ? ['lista', 'texto', 'proyectos'] : [tipo];
    for (const t of orden) {
      const items = intentos[t]();
      if (items) return { titulo, tipo: t, items };
    }
    return { titulo, tipo: 'libre', md: blancoFinal(lineas).join('\n') };
  }

  function mdAModelo(md) {
    md = String(md || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    const modelo = { previo: '', nombre: '', titular: '', contacto: [], secciones: [], noTengo: [], comentarios: [] };
    md = md.replace(/<!--([\s\S]*?)-->/g, (m, inner) => {
      if (/^\s*NO_TENGO/.test(inner)) {
        modelo.noTengo = inner.replace(/^\s*NO_TENGO[^\n]*/, '').split('\n').map(l => l.replace(/^\s*[-*+]\s*/, '').trim()).filter(Boolean);
      } else modelo.comentarios.push(m);
      return '';
    });
    const lineas = md.split('\n');
    let i = 0;
    const previo = [];
    while (i < lineas.length && !/^#\s+/.test(lineas[i]) && !/^##\s+/.test(lineas[i])) previo.push(lineas[i++]);
    modelo.previo = blancoFinal(previo).join('\n');
    if (i < lineas.length && /^#\s+/.test(lineas[i])) { modelo.nombre = lineas[i].replace(/^#\s+/, '').trim(); i++; }
    const cabecera = [];
    while (i < lineas.length && !/^##\s+/.test(lineas[i])) {
      const t = lineas[i].trim();
      if (t && !/^---+$/.test(t)) cabecera.push(t);
      i++;
    }
    if (cabecera.length && !esContacto(cabecera[0])) modelo.titular = sinNegrita(cabecera.shift());
    // Un campo por dato. "junto": en el CV va en el mismo renglón que el anterior, separado con " | "
    modelo.contacto = cabecera.flatMap(l => l.split(/\s+[|·]\s+/).filter(x => x.trim()).map((x, k) => ({ texto: x.trim(), junto: k > 0 })));
    let sec = null;
    for (; i < lineas.length; i++) {
      if (/^##\s+/.test(lineas[i])) {
        if (sec) modelo.secciones.push(leerSeccion(sec.titulo, sec.lineas));
        sec = { titulo: lineas[i].replace(/^##\s+/, '').trim(), lineas: [] };
      } else if (sec) sec.lineas.push(lineas[i]);
    }
    if (sec) modelo.secciones.push(leerSeccion(sec.titulo, sec.lineas));
    return modelo;
  }

  const limpio = s => String(s ?? '').replace(/\s+/g, ' ').trim();
  const italica = s => (limpio(s) ? `*${limpio(s)}*` : '');
  const rango = (d, h) => [limpio(d), limpio(h)].filter(Boolean).join(' - ');

  function cuerpoSeccion(s) {
    const it = s.items || [];
    if (s.tipo === 'libre') return String(s.md || '').replace(/\r\n?/g, '\n').trim();
    if (s.tipo === 'texto') return it.map(p => String(p).trim()).filter(Boolean).join('\n\n');
    if (s.tipo === 'lista')
      return it.filter(x => limpio(x.texto)).map(x => `- ${limpio(x.categoria) ? `**${limpio(x.categoria)}:** ` : ''}${limpio(x.texto)}`).join('\n');
    if (s.tipo === 'educacion')
      return it.filter(x => limpio(x.institucion)).map(x =>
        `- ${[`**${limpio(x.institucion)}**`, limpio(x.titulo), italica(x.fechas)].filter(Boolean).join(' | ')}`).join('\n');
    const encabezado = s.tipo === 'experiencia'
      ? x => [`**${limpio(x.empresa)}**`, limpio(x.puesto), italica(rango(x.desde, x.hasta))]
      : x => [`**${limpio(x.nombre)}**`, ...String(x.contexto || '').split(/\s+\|\s+/).map(italica), limpio(x.tecnologias)];
    const clave = s.tipo === 'experiencia' ? 'empresa' : 'nombre';
    return it.filter(x => limpio(x[clave])).map(x => {
      const vin = (x.vinetas || []).map(limpio).filter(Boolean).map(v => `- ${v}`).join('\n');
      return encabezado(x).filter(Boolean).join(' | ') + (vin ? `\n\n${vin}` : '');
    }).join('\n\n');
  }

  function modeloAMd(m) {
    const partes = [];
    if (limpio(m.previo)) partes.push(String(m.previo).trim());
    if (limpio(m.nombre)) partes.push(`# ${limpio(m.nombre)}`);
    if (limpio(m.titular)) partes.push(`**${limpio(m.titular)}**`);
    const renglones = [];
    let nuevo = true;
    for (const c of m.contacto || []) {
      if (!c.junto) nuevo = true;
      if (!limpio(c.texto)) continue;
      if (nuevo || !renglones.length) renglones.push([]);
      renglones[renglones.length - 1].push(limpio(c.texto));
      nuevo = false;
    }
    const contacto = renglones.map(r => r.join(' | '));
    // Sin titular, el primer renglón tiene que verse como contacto: "CABA" solo se leería como titular
    if (!limpio(m.titular)) while (contacto.length > 1 && !esContacto(contacto[0])) contacto.splice(0, 2, `${contacto[0]} | ${contacto[1]}`);
    partes.push(...contacto);
    for (const s of m.secciones || []) {
      if (!limpio(s.titulo)) continue;
      const cuerpo = cuerpoSeccion(s);
      partes.push(`## ${limpio(s.titulo)}` + (cuerpo ? `\n\n${cuerpo}` : ''));
    }
    for (const c of m.comentarios || []) partes.push(c);
    const nt = (m.noTengo || []).map(limpio).filter(Boolean);
    if (nt.length) partes.push(`<!-- NO_TENGO\n${nt.map(x => `- ${x.replace(/-->/g, '- ->')}`).join('\n')}\n-->`);
    return partes.join('\n\n') + '\n';
  }

  // Problemas que impiden guardar (campos obligatorios vacíos)
  function problemas(m, T) {
    const p = [];
    if (!limpio(m.nombre)) p.push(T('problema.nombre'));
    if (!(m.secciones || []).some(s => limpio(s.titulo))) p.push(T('problema.secciones'));
    for (const s of m.secciones || []) {
      const t = limpio(s.titulo) || T('problema.sin_titulo');
      if (!limpio(s.titulo)) p.push(T('problema.seccion'));
      for (const x of s.items || []) {
        if (s.tipo === 'experiencia' && !limpio(x.empresa) && (limpio(x.puesto) || (x.vinetas || []).some(limpio))) p.push(T('problema.trabajo', { seccion: t }));
        if (s.tipo === 'proyectos' && !limpio(x.nombre) && (limpio(x.tecnologias) || (x.vinetas || []).some(limpio))) p.push(T('problema.proyecto', { seccion: t }));
        if (s.tipo === 'educacion' && !limpio(x.institucion) && limpio(x.titulo)) p.push(T('problema.estudio', { seccion: t }));
        if (s.tipo === 'educacion' && limpio(x.institucion) && !limpio(x.titulo)) p.push(T('problema.estudio_titulo', { seccion: t, institucion: limpio(x.institucion) }));
      }
    }
    return [...new Set(p)];
  }

  return { mdAModelo, modeloAMd, problemas, tipoPorTitulo };
})();
if (typeof module !== 'undefined') module.exports = ModeloCv;
