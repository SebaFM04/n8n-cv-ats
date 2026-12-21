// Valida el CV que manda el editor antes de guardarlo y arma el comando que respalda la versión anterior.
// El archivo de destino es siempre cv_maestro.md de la carpeta del proyecto: no sale del pedido.
// sistema: 'windows' o 'linux', igual que en 01_entradas.js
const config = { proyecto: '__CARPETA_PROYECTO__', sistema: 'windows' };
/*TOKEN*/
validarToken($input.first().json);
const form = $input.first().json.body || $input.first().json;
const md = String(form.md || '').replace(/\r\n?/g, '\n');

/*PARSER*/

if (!md.trim()) throw new Error('El CV vino vacío.');
if (md.length > 200000) throw new Error('El CV es demasiado largo (más de 200 KB).');
const { cv } = mdACv(md);
if (!cv.name) throw new Error('El CV tiene que empezar con tu nombre (# Nombre).');
if (!cv.sections.length) throw new Error('El CV necesita al menos una sección con contenido.');

const ahora = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
const sello = ahora.slice(0, 10) + '_' + ahora.slice(11, 19).replace(/:/g, '');
const respaldo = `historial_cv/cv_maestro_${sello}.md`;
const win = p => p.replace(/\//g, '\\');
const p = config.proyecto.replace(/[\\/]+$/, '');
const comando = config.sistema === 'windows'
  // Cada if va entre paréntesis: en cmd, "if x a & b" hace que b también dependa del if
  ? `(if not exist "${win(p)}\\historial_cv" mkdir "${win(p)}\\historial_cv") & (if exist "${win(p)}\\cv_maestro.md" (copy /y "${win(p)}\\cv_maestro.md" "${win(p)}\\${win(respaldo)}" >nul && echo respaldado) else (echo nuevo))`
  : `mkdir -p "${p}/historial_cv" && if [ -f "${p}/cv_maestro.md" ]; then cp "${p}/cv_maestro.md" "${p}/${respaldo}" && echo respaldado; else echo nuevo; fi`;
return [{ json: { md: md.endsWith('\n') ? md : md + '\n', comando, respaldo: config.sistema === 'windows' ? win(respaldo) : respaldo, ruta: `${p}/cv_maestro.md` } }];
