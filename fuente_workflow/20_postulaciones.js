// Mis postulaciones: GET /webhook/cv/postulaciones las lista, POST (multipart: carpeta, estado) cambia el estado de una.
// Arma el comando para scripts/postulaciones.js. Carpeta y estado se validan acá porque van a la línea de comandos.
const config = { proyecto: '__CARPETA_PROYECTO__', sistema: 'windows' };
/*TEXTOS*/
/*TOKEN*/
const pedido = $input.first().json;
const T = validarToken(pedido);
const form = pedido.body || {};
const cambiar = !!(form.carpeta || form.estado);
const carpeta = String(form.carpeta || '');
const estado = String(form.estado || '');
if (cambiar && !/^\d{4}-\d{2}-\d{2}_[A-Za-z0-9_-]+$/.test(carpeta)) throw new Error(T('error.carpeta'));
if (cambiar && !['generada', 'enviada', 'entrevista', 'oferta', 'rechazo'].includes(estado)) throw new Error(T('error.estado'));
const ruta = p => (config.sistema === 'windows' ? p.replace(/\//g, '\\') : p);
const base = config.proyecto.replace(/[\\/]+$/, '');
return [
  {
    json: {
      lang: T.idioma,
      comando: `node "${ruta(`${base}/scripts/postulaciones.js`)}" "${ruta(`${base}/salidas`)}" ${cambiar ? `cambiar ${carpeta} ${estado}` : 'listar'} --idioma ${T.idioma}`,
    },
  },
];
