// Valida el CV que manda el editor antes de guardarlo y arma el comando que respalda la versión anterior.
// El archivo de destino es siempre cv_maestro.md de la carpeta del proyecto: no sale del pedido.
const config = { proyecto: '__CARPETA_PROYECTO__' };
/*TEXTOS*/
/*TOKEN*/
const T = validarToken($input.first().json);
const form = $input.first().json.body || $input.first().json;
const md = String(form.md || '')
  .replace(/^\ufeff/, '')
  .replace(/\r\n?/g, '\n');

/*COMUNES*/
/*PARSER*/

if (!md.trim()) throw new Error(T('error.cv_vacio'));
if (md.length > 200000) throw new Error(T('error.cv_largo'));
const { cv } = mdACv(md);
if (!cv.name) throw new Error(T('error.cv_sin_nombre'));
if (!cv.sections.length) throw new Error(T('error.cv_sin_secciones'));

const sello = selloLocal(new Date());
const respaldo = `historial_cv/cv_maestro_${sello}.md`;
const p = config.proyecto.replace(/[\\/]+$/, '');
const w = rutaWindows(p);
// Cada if va entre paréntesis: en cmd, "if x a & b" hace que b también dependa del if
const comando = `(if not exist "${w}\\historial_cv" mkdir "${w}\\historial_cv") & (if exist "${w}\\cv_maestro.md" (copy /y "${w}\\cv_maestro.md" "${w}\\${rutaWindows(respaldo)}" >nul && echo respaldado) else (echo nuevo))`;
return [
  {
    json: {
      lang: T.idioma,
      md: md.endsWith('\n') ? md : md + '\n',
      comando,
      respaldo: rutaWindows(respaldo),
      ruta: `${p}/cv_maestro.md`,
    },
  },
];
