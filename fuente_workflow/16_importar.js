// Valida el CV que se sube para importar (POST /webhook/cv/importar, multipart "archivo") y arma dónde guardarlo.
// Se guarda una copia en importados\ (Execute Command no recibe binarios); importar_cv.py la borra al leerla.
const config = { proyecto: '__CARPETA_PROYECTO__' };
/*TEXTOS*/
/*TOKEN*/
/*COMUNES*/
const item = $input.first();
const T = validarToken(item.json);
const [clave, info] = Object.entries(item.binary || {})[0] || [];
if (!clave) throw new Error(T('importar.sin_archivo'));
const nombre = String(info.fileName || '');
const ext = (nombre.toLowerCase().match(/\.(md|markdown|txt|tex|docx|pdf)$/) || [])[1];
if (!ext) throw new Error(T('importar.formato'));
const datos = await this.helpers.getBinaryDataBuffer(0, clave);
if (datos.length > 5 * 1024 * 1024) throw new Error(T('importar.pesado'));
if (!datos.length) throw new Error(T('importar.vacio'));

const sello = selloLocal(new Date()) + '_' + Math.random().toString(36).slice(2, 8);
const p = config.proyecto.replace(/[\\/]+$/, '');
const w = rutaWindows(p);
const ruta = `${p}/importados/${sello}.${ext}`;
const comandoMkdir = `if not exist "${w}\\importados" mkdir "${w}\\importados"`;
const comando = `"${w}\\importar.bat" "${rutaWindows(ruta)}" ${T.idioma}`;
return [{ json: { lang: T.idioma, ruta, nombre, ext, comandoMkdir, comando }, binary: { data: item.binary[clave] } }];
