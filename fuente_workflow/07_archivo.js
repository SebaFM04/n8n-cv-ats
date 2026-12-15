// Valida el pedido de descarga (/webhook/cv/archivo?carpeta=...&nombre=...) para que solo se lea dentro de salidas\.
const q = $input.first().json.query || {};
const carpeta = String(q.carpeta || '');
const nombre = String(q.nombre || '');
if (!/^[A-Za-z0-9_-]+$/.test(carpeta) || !/^[A-Za-z0-9_.-]+\.(pdf|docx|md|json)$/.test(nombre) || nombre.includes('..'))
  throw new Error('Archivo no válido.');
const tipos = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  md: 'text/markdown; charset=utf-8', json: 'application/json; charset=utf-8' };
const ext = nombre.split('.').pop();
return [{ json: { ruta: `__CARPETA_PROYECTO__/salidas/${carpeta}/${nombre}`, nombre, tipo: tipos[ext] } }];
