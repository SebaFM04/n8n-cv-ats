// Valida el pedido de descarga (/webhook/cv/archivo?carpeta=...&nombre=...[&ver=1]) para que solo se lea dentro de salidas\.
// Con ver=1 el archivo se abre en el navegador (inline) en vez de descargarse: lo usa "Abrir PDF en pestaña nueva" y la vista previa.
/*TEXTOS*/
/*TOKEN*/
const T = validarToken($input.first().json);
const q = $input.first().json.query || {};
const carpeta = String(q.carpeta || '');
const nombre = String(q.nombre || '');
if (!/^[A-Za-z0-9_-]+$/.test(carpeta) || !/^[A-Za-z0-9_.-]+\.(pdf|docx|md|json|txt|tex|png)$/.test(nombre) || nombre.includes('..'))
  throw new Error(T('error.archivo'));
const tipos = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  md: 'text/markdown; charset=utf-8',
  json: 'application/json; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  tex: 'application/x-tex; charset=utf-8',
  png: 'image/png',
};
const ext = nombre.split('.').pop();
const ver = String(q.ver || '') === '1' || ext === 'png';
return [
  {
    json: {
      ruta: `__CARPETA_PROYECTO__/salidas/${carpeta}/${nombre}`,
      nombre,
      tipo: tipos[ext],
      disposicion: ver ? 'inline' : 'attachment',
    },
  },
];
