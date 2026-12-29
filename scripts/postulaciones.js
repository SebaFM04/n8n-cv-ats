// Mis postulaciones: cada adaptación deja un postulacion.json en su carpeta de salidas\. No hay otra base: si borrás la carpeta, sale de la lista.
// Uso: node postulaciones.js <carpeta salidas> listar
//      node postulaciones.js <carpeta salidas> cambiar <carpeta> <estado>
//      --idioma en: idioma de los mensajes (por defecto, español)
// Imprime un JSON: { ok, postulaciones, avisos, estados } o { ok: false, message }. Siempre sale con código 0, así la página recibe el motivo.
const fs = require('fs');
const path = require('path');
const { textosDe, idiomaPedido } = require('./textos_node.js');
const { fechaLocal, ESTADOS_POSTULACION: ESTADOS } = require('./comunes.js');

const T = textosDe(idiomaPedido());

const CARPETA = /^\d{4}-\d{2}-\d{2}_[A-Za-z0-9_-]+$/;
const DIAS_SIN_RESPUESTA = 7;

// Días de calendario entre dos fechas AAAA-MM-DD
const diasEntre = (desde, hasta) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86400000);

function listar(salidas, hoy = fechaLocal(new Date())) {
  const postulaciones = [];
  const avisos = [];
  const carpetas = fs.existsSync(salidas)
    ? fs.readdirSync(salidas, { withFileTypes: true }).filter(d => d.isDirectory() && CARPETA.test(d.name))
    : [];
  for (const { name } of carpetas) {
    const archivo = path.join(salidas, name, 'postulacion.json');
    if (!fs.existsSync(archivo)) continue;
    let p;
    try {
      p = leerFicha(archivo, name);
    } catch (e) {
      avisos.push(/** @type {Error} */ (e).message);
      continue;
    }
    const texto = k => (typeof p[k] === 'string' ? p[k] : '');
    const estado = ESTADOS.includes(p.estado) ? p.estado : 'generada';
    const enviada = /^\d{4}-\d{2}-\d{2}$/.test(p.enviada) ? p.enviada : '';
    const dias = enviada ? Math.max(0, diasEntre(enviada, hoy)) : null;
    postulaciones.push({
      carpeta: name,
      empresa: texto('empresa'),
      puesto: texto('puesto'),
      url: /^https?:\/\//i.test(texto('url')) ? p.url : '',
      ats: texto('ats'),
      fecha: name.slice(0, 10),
      estado,
      enviada,
      dias,
      sinRespuesta: estado === 'enviada' && dias >= DIAS_SIN_RESPUESTA,
      cv: fs.existsSync(path.join(salidas, name, texto('cv') || '-')) ? p.cv : '',
      aviso: fs.existsSync(path.join(salidas, name, 'aviso.txt')),
    });
  }
  postulaciones.sort((a, b) => b.carpeta.localeCompare(a.carpeta));
  return { ok: true, postulaciones, avisos, estados: ESTADOS };
}

// Lanza un error si no se puede leer o si no es una ficha ("null" es JSON válido)
function leerFicha(archivo, carpeta) {
  /** @type {any} */
  let p = null;
  try {
    p = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  } catch {
    /* se avisa abajo */
  }
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error(T('postu.rota', { carpeta }));
  return p;
}

function cambiar(salidas, carpeta, estado, hoy = fechaLocal(new Date())) {
  if (!CARPETA.test(carpeta)) throw new Error(T('error.carpeta'));
  if (!ESTADOS.includes(estado)) throw new Error(T('error.estado'));
  const archivo = path.join(salidas, carpeta, 'postulacion.json');
  if (!fs.existsSync(archivo)) throw new Error(T('postu.no_esta'));
  const p = leerFicha(archivo, carpeta);
  p.estado = estado;
  // La fecha de envío se anota la primera vez y se conserva al pasar a entrevista, oferta o rechazo
  if (estado === 'generada') p.enviada = '';
  else if (!p.enviada) p.enviada = hoy;
  // Primero a un archivo aparte: si se corta a la mitad, no se pierde el original
  fs.writeFileSync(`${archivo}.tmp`, JSON.stringify(p, null, 2) + '\n', 'utf8');
  fs.renameSync(`${archivo}.tmp`, archivo);
  return listar(salidas, hoy);
}

if (typeof module !== 'undefined') module.exports = { listar, cambiar };
if (require.main === module) {
  const [salidas, accion, carpeta, estado] = process.argv.slice(2);
  let r;
  try {
    r = accion === 'cambiar' ? cambiar(salidas, carpeta, estado) : listar(salidas);
  } catch (e) {
    r = { ok: false, message: e.message };
  }
  process.stdout.write(JSON.stringify(r));
}
