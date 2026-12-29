// Funciones y listas que usan varios nodos y scripts. Se pega en los nodos donde dice /*COMUNES*/ (ver MODULOS en assemble.py).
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

// Estados de "Mis postulaciones", en orden. La página los recibe con la lista
const ESTADOS_POSTULACION = ['generada', 'enviada', 'entrevista', 'oferta', 'rechazo'];

// assemble.py busca esta línea entera para sacarla al pegar el archivo en los nodos
// prettier-ignore
if (typeof module !== 'undefined') module.exports = { sinAcentos, rutaWindows, fechaLocal, selloLocal, textoDePagina, ESTADOS_POSTULACION };
