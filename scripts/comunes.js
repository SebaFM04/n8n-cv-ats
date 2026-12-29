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

// Estados de "Mis postulaciones", en orden. La página los recibe con la lista
const ESTADOS_POSTULACION = ['generada', 'enviada', 'entrevista', 'oferta', 'rechazo'];

// assemble.py busca esta línea entera para sacarla al pegar el archivo en los nodos
// prettier-ignore
if (typeof module !== 'undefined') module.exports = { sinAcentos, rutaWindows, fechaLocal, selloLocal, ESTADOS_POSTULACION };
