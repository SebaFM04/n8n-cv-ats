// Convierte un CV en Markdown a la estructura que usan render_pdf.py y render_docx.js.
// Normaliza para ATS: saca el formato Markdown, deja los enlaces como texto visible,
// pasa fechas "Agosto 2026" a "08/2026" y cambia guiones largos por guiones simples.
function mdACv(md) {
  const MESES = {
    enero: '01',
    febrero: '02',
    marzo: '03',
    abril: '04',
    mayo: '05',
    junio: '06',
    julio: '07',
    agosto: '08',
    septiembre: '09',
    setiembre: '09',
    octubre: '10',
    noviembre: '11',
    diciembre: '12',
    january: '01',
    february: '02',
    march: '03',
    april: '04',
    may: '05',
    june: '06',
    july: '07',
    august: '08',
    september: '09',
    october: '10',
    november: '11',
    december: '12',
  };
  const fechas = s =>
    s.replace(/([A-Za-zñÑ]+)\s+(?:de\s+)?(\d{4})/g, (m, mes, a) => {
      const k = mes.toLowerCase();
      return MESES[k] ? `${MESES[k]}/${a}` : m;
    });
  const enlace = (texto, url) => {
    if (/^[^\s]+\.[^\s]+$/.test(texto)) return texto; // el texto ya es una dirección
    return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  };
  // Nombres que llevan los guiones bajos: no son negrita
  const METODOS_PYTHON =
    /^(init|main|name|new|del|call|str|repr|len|eq|hash|iter|next|enter|exit|getitem|setitem|getattr|setattr|dict|file|all|doc|slots)$/;
  const limpiar = s =>
    fechas(
      String(s)
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, t, u) => enlace(t, u))
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, (m, t) => (METODOS_PYTHON.test(t) ? m : t))
        .replace(/(^|[^*\w])\*(?!\s)([^*]*[^*\s])\*/g, '$1$2') // con espacios adentro no es itálica: "2 * 3 * 4"
        .replace(/(^|\s)_([^_]+)_/g, '$1$2')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\s*[—–]\s*/g, ' - ')
        .replace(/\s+·\s+/g, ' | ')
        .replace(/\s+/g, ' ')
        .trim(),
    );
  const esFecha = s => /\d{4}|actualidad|presente|en curso|present|current/i.test(s);
  const esNegrita = s => /^\*\*[^*]+\*\*:?$/.test(s.trim());
  const esItalica = s => /^\*[^*]+\*$|^_[^_]+_$/.test(s.trim());
  const EMPIEZA_CON_MES =
    /^(ene(ro)?|feb(rero)?|mar(zo)?|abr(il)?|mayo?|jun(io)?|jul(io)?|ago(sto)?|sep(t|tiembre)?|set(iembre)?|oct(ubre)?|nov(iembre)?|dic(iembre)?|january|february|march|apr(il)?|june?|july?|aug(ust)?|september|october|november|dec(ember)?)\.?\s/i;
  const SIGUE_HASTA_HOY = /\d{4}\s*([-–—]|\s(a|hasta|to|until)\s)\s*(la\s+)?(actual(idad)?|presente?|hoy|en curso|current|now|today)\s*$/i;
  // Las partes de un encabezado que son fechas. Un año al final ("Pasante 2023") cuenta solo si no hay una fecha clara y, en un trabajo,
  // si queda otra parte para el puesto. El editor de la página tiene la misma regla (ModeloCv en web/index.html).
  const fechasDe = (partes, esTrabajo) => {
    const conAnio = partes.filter(p => /\d{4}\s*$/.test(p));
    const claras = partes.filter(
      p =>
        (esFecha(p) && (esItalica(p) || /^\s*[\d(]/.test(p))) ||
        ((conAnio.includes(p) || SIGUE_HASTA_HOY.test(p)) && EMPIEZA_CON_MES.test(p.trim())),
    );
    if (claras.length) return claras;
    return esTrabajo && !partes.some(p => !esNegrita(p) && !conAnio.includes(p)) ? [] : conAnio;
  };
  // Un mail, un teléfono o un enlace: es contacto, no titular
  const esContacto = s =>
    !esNegrita(s) &&
    /[^\s@]+@[^\s@]+\.[a-z]{2,}|https?:\/\/|www\.|(linkedin|github|gitlab)\.com|\+\s*\d[\d\s().-]{6,}|(\d[\s().-]*){10,}/i.test(s);

  // Comentarios HTML: se ignoran en el CV, pero <!-- NO_TENGO ... --> se usa como reglas para la IA
  let noTengo = [];
  // Algunos editores guardan con una marca invisible al principio ("UTF-8 con BOM")
  md = String(md).replace(/^\ufeff/, '');
  md = md.replace(/<!--([\s\S]*?)-->/g, (m, inner) => {
    if (/^\s*NO_TENGO/.test(inner)) {
      noTengo = inner
        .replace(/^\s*NO_TENGO\s*/, '')
        .split(/\r?\n/)
        .map(l => l.replace(/^\s*[-*+]\s*/, '').trim())
        .filter(Boolean);
    }
    return '';
  });

  const lines = md.split(/\r?\n/);
  const cv = { name: '', headline: '', contact: [], sections: [], keywords: '' };
  let i = 0;
  while (i < lines.length && !/^#\s+/.test(lines[i])) i++;
  if (i < lines.length) {
    cv.name = limpiar(lines[i].replace(/^#\s+/, ''));
    i++;
  }

  // Encabezado: primera línea = titular (si no es un dato de contacto), el resto hasta la primera sección = contacto
  const cabecera = [];
  while (i < lines.length && !/^##\s+/.test(lines[i])) {
    if (lines[i].trim() && !/^---+$/.test(lines[i].trim())) cabecera.push(lines[i].trim());
    i++;
  }
  if (cabecera.length && !esContacto(cabecera[0])) cv.headline = limpiar(cabecera.shift());
  cv.contact = cabecera.map(limpiar);

  let sec = null;
  let parrafo = [];
  const cerrarParrafo = () => {
    if (sec && parrafo.length) sec[1].push(['p', limpiar(parrafo.join(' '))]);
    parrafo = [];
  };
  const tituloSec = () => (sec ? sec[0] : '');

  const encabezadoEntrada = raw => {
    const partes = raw.split(/\s+\|\s+/);
    const esTrabajo = /EXPERIENCIA|EXPERIENCE|TRABAJO|EMPLEO/i.test(tituloSec());
    const fechasP = fechasDe(partes, esTrabajo);
    const resto = partes.filter(p => !fechasP.includes(p));
    if (esTrabajo) {
      const empresa = resto.filter(esNegrita).map(limpiar);
      const otros = resto.filter(p => !esNegrita(p)).map(limpiar);
      const puesto = otros.join(' | ') || empresa.shift() || '';
      return ['job', puesto, empresa.join(' | '), fechasP.map(limpiar).join(' | ')];
    }
    const italicas = resto.filter(esItalica).map(limpiar);
    const principales = resto.filter(p => !esItalica(p)).map(limpiar);
    return ['proj', principales.join(' | '), [...italicas, ...fechasP.map(limpiar)].join(' | ')];
  };

  for (; i < lines.length; i++) {
    const l = lines[i];
    const t = l.trim();
    if (/^##\s+/.test(l)) {
      cerrarParrafo();
      sec = [limpiar(l.replace(/^##\s+/, '')).toUpperCase(), []];
      cv.sections.push(sec);
      continue;
    }
    if (!sec) continue;
    if (!t || /^---+$/.test(t)) {
      cerrarParrafo();
      continue;
    }
    if (/^###\s+/.test(t)) {
      cerrarParrafo();
      sec[1].push(encabezadoEntrada(t.replace(/^###\s+/, '')));
      continue;
    }
    const vineta = t.match(/^[-*+]\s+(.*)$/);
    if (vineta) {
      cerrarParrafo();
      const v = vineta[1];
      const kv = v.match(/^\*\*([^*]+?):\*\*\s*(.+)$/) || v.match(/^\*\*([^*]+?)\*\*:\s*(.+)$/);
      if (/EDUCACI|EDUCATION|FORMACI[OÓ]N ACAD/i.test(tituloSec()) && v.includes(' | ')) {
        const partes = v.split(/\s+\|\s+/);
        const inst = partes.filter(esNegrita).map(limpiar);
        const fechasP = partes.filter(p => !esNegrita(p) && esFecha(p) && (esItalica(p) || /^\s*[\d(]/.test(p)));
        const titulo = partes.filter(p => !esNegrita(p) && !fechasP.includes(p)).map(limpiar);
        sec[1].push(['edu', titulo.join(' | ') || inst.shift() || '', inst.join(' | '), fechasP.map(limpiar).join(' | ')]);
      } else if (kv) {
        sec[1].push(['kv', limpiar(kv[1]), limpiar(kv[2])]);
      } else {
        sec[1].push(['b', limpiar(v)]);
      }
      continue;
    }
    if (/^\*\*[^*]+\*\*/.test(t) && (t.includes(' | ') || esNegrita(t))) {
      cerrarParrafo();
      sec[1].push(encabezadoEntrada(t));
      continue;
    }
    parrafo.push(t);
  }
  cerrarParrafo();
  cv.sections = cv.sections.filter(s => s[1].length);
  return { cv, noTengo };
}

// assemble.py busca esta línea entera para sacarla al pegar el archivo en los nodos
// prettier-ignore
if (typeof module !== 'undefined') module.exports = { mdACv };
