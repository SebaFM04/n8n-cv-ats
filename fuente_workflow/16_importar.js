// Valida el CV que se sube para importar (POST /webhook/cv/importar, multipart "archivo") y arma dónde guardarlo.
// Se guarda una copia en importados\ (Execute Command no recibe binarios); importar_cv.py la borra al leerla.
// sistema: 'windows' o 'linux', igual que en 01_entradas.js
const config = { proyecto: '__CARPETA_PROYECTO__', sistema: 'windows' };
/*TOKEN*/
const item = $input.first();
validarToken(item.json);
const [clave, info] = Object.entries(item.binary || {})[0] || [];
if (!clave) throw new Error('No llegó ningún archivo.');
const nombre = String(info.fileName || '');
const ext = (nombre.toLowerCase().match(/\.(md|markdown|txt|tex|docx|pdf)$/) || [])[1];
if (!ext) throw new Error('Formato no soportado. Subí tu CV en .md, .txt, .tex, .docx o .pdf.');
const datos = await this.helpers.getBinaryDataBuffer(0, clave);
if (datos.length > 5 * 1024 * 1024) throw new Error('El archivo pesa más de 5 MB.');
if (!datos.length) throw new Error('El archivo está vacío.');

const ahora = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
const sello = ahora.slice(0, 10) + '_' + ahora.slice(11, 19).replace(/:/g, '') + '_' + Math.random().toString(36).slice(2, 8);
const p = config.proyecto.replace(/[\\/]+$/, '');
const win = s => s.replace(/\//g, '\\');
const ruta = `${p}/importados/${sello}.${ext}`;
const comandoMkdir = config.sistema === 'windows'
  ? `if not exist "${win(p)}\\importados" mkdir "${win(p)}\\importados"`
  : `mkdir -p "${p}/importados"`;
const comando = config.sistema === 'windows'
  ? `"${win(p)}\\importar.bat" "${win(ruta)}"`
  : `python3 "${p}/scripts/importar_cv.py" "${ruta}" --borrar`;
return [{ json: { ruta, nombre, ext, comandoMkdir, comando }, binary: { data: item.binary[clave] } }];
