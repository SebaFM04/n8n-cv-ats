// Funciones y listas que usan varios nodos y scripts. Se pega en los nodos donde dice /*COMUNES*/ (ver MODULOS en assemble.py)
// y va también en la página (ver 19_pagina.js).
// La extensión tiene las suyas: no puede cargar archivos de esta carpeta.
const sinAcentos = s =>
  String(s == null ? '' : s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

// Ruta con barras de Windows, para la línea de comandos
const rutaWindows = r => String(r).replace(/\//g, '\\');

// Fecha y hora de esta PC. toISOString() no sirve: da la de Greenwich y a la noche ya es "mañana"
const dosCifras = n => String(n).padStart(2, '0');
const fechaLocal = d => `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;
// AAAA-MM-DD_HHMMSS: con esto empiezan las carpetas de salidas\ y los respaldos del CV
const selloLocal = d => `${fechaLocal(d)}_${[d.getHours(), d.getMinutes(), d.getSeconds()].map(dosCifras).join('')}`;

// El HTML de una página con sus acentos, también si no está en UTF-8. bytes: un Buffer; tipo: el Content-Type, si se sabe.
// Si se lee bien como UTF-8, es UTF-8. Si no, vale lo que dice el servidor o la etiqueta <meta>, y al final el juego de Windows.
const textoDePagina = (bytes, tipo = '') => {
  const leer = (juego, fatal = false) => {
    try {
      return new TextDecoder(juego, { fatal }).decode(bytes);
    } catch {
      return null; // no es ese, o no existe
    }
  };
  const utf8 = leer('utf-8', true);
  if (utf8 !== null) return utf8;
  const inicio = bytes.subarray(0, 4096).toString('latin1');
  const [, juego] = tipo.match(/charset=["']?([\w-]+)/i) || inicio.match(/<meta[^>]+charset=["']?([\w-]+)/i) || [];
  return (juego && leer(juego)) || leer('windows-1252') || '';
};

// Qué es una fecha, una negrita o un dato de contacto en el Markdown de un CV. Lo usan md_parser.js y el editor
// de la página (ModeloCv en web/index.html), que lo leen, y cv_a_texto.js, que lo escribe: si no dicen lo mismo, un dato cambia de lugar al corregir el CV.
const esFecha = s => /\d{4}|actualidad|presente|en curso|present|current/i.test(s);
const esNegrita = s => /^\*\*[^*]+\*\*:?$/.test(s.trim());
const esItalica = s => /^\*[^*]+\*$|^_[^_]+_$/.test(s.trim());
const EMPIEZA_CON_MES =
  /^(ene(ro)?|feb(rero)?|mar(zo)?|abr(il)?|mayo?|jun(io)?|jul(io)?|ago(sto)?|sep(t|tiembre)?|set(iembre)?|oct(ubre)?|nov(iembre)?|dic(iembre)?|january|february|march|apr(il)?|june?|july?|aug(ust)?|september|october|november|dec(ember)?)\.?\s/i;
const SIGUE_HASTA_HOY = /\d{4}\s*([-–—]|\s(a|hasta|to|until)\s)\s*(la\s+)?(actual(idad)?|presente?|hoy|en curso|current|now|today)\s*$/i;
// Se ve que es una fecha por cómo está escrita: en itálica, o empieza con un número
const fechaClara = p => esFecha(p) && (esItalica(p) || /^\s*[\d(]/.test(p));
// Todo lo que dice es una fecha: "2024", "Marzo 2024", "Verano 2023", "08/2025 - Actualidad"
const PALABRA_DE_FECHA =
  /^(de|a|al|la|hasta|to|until|actual(idad)?|presente?|hoy|en|curso|current|now|today|verano|otoño|invierno|primavera|summer|fall|autumn|winter|spring)$/i;
const soloFecha = p => /\d/.test(p) && (p.match(/\p{L}+/gu) || []).every(x => PALABRA_DE_FECHA.test(x) || EMPIEZA_CON_MES.test(`${x} `));
// Las partes de un encabezado (lo que separa la barra) que son fechas. Un año al final ("Pasante 2023") cuenta solo si no hay una fecha clara
// y, en un trabajo, si queda otra parte para el puesto.
// En lo demás, el nombre nunca es la fecha: "TP Final 2025" o "2048 Game". Es la parte en negrita o, si no hay, la primera que puede serlo.
const fechasDe = (partes, esTrabajo) => {
  const nombre = esTrabajo || partes.some(esNegrita) ? null : partes.find(p => !esItalica(p) && !soloFecha(p));
  partes = partes.filter(p => p !== nombre);
  const conAnio = partes.filter(p => /\d{4}\s*$/.test(p));
  const claras = partes.filter(p => fechaClara(p) || ((conAnio.includes(p) || SIGUE_HASTA_HOY.test(p)) && EMPIEZA_CON_MES.test(p.trim())));
  if (claras.length) return claras;
  return esTrabajo && !partes.some(p => !esNegrita(p) && !conAnio.includes(p)) ? [] : conAnio;
};
// En un estudio, solo las claras: "título en trámite" o "Plan 2015" son parte del título
const fechasDeEstudio = partes => partes.filter(p => !esNegrita(p) && fechaClara(p));
// Un mail, un teléfono o un enlace: es contacto, no titular
const ES_CONTACTO = /[^\s@]+@[^\s@]+\.[a-z]{2,}|https?:\/\/|www\.|(linkedin|github|gitlab)\.com|\+\s*\d[\d\s().-]{6,}|(\d[\s().-]*){10,}/i;
const esContacto = s => !esNegrita(s) && ES_CONTACTO.test(s);

// Estados de "Mis postulaciones", en orden. La página los recibe con la lista
const ESTADOS_POSTULACION = ['generada', 'enviada', 'entrevista', 'oferta', 'rechazo'];

// assemble.py busca esta línea entera para sacarla al pegar el archivo en los nodos
// prettier-ignore
if (typeof module !== 'undefined') module.exports = { sinAcentos, rutaWindows, fechaLocal, selloLocal, textoDePagina, esFecha, esNegrita, esItalica, fechasDe, fechasDeEstudio, ES_CONTACTO, esContacto, ESTADOS_POSTULACION };
