// Elige el CV fuente: el .md subido en el formulario o, si no hay, cv_maestro.md de la carpeta.
const e = $('Obtener entradas').first().json;
/*TEXTOS*/
const T = textosDe(e.lang);
let md = e.md;
let origenCv = e.mdNombre ? T('origen.cv_subido', { archivo: e.mdNombre }) : '';
if (!md) {
  md = (await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8');
  origenCv = 'cv_maestro.md';
}

/*COMUNES*/
/*PARSER*/

const { cv, noTengo } = mdACv(md);
// "Ordenar con Claude" recibe el texto crudo de un CV importado: no tiene formato todavía
if (e.modo === 'ordenar') {
  if (md.replace(/\s/g, '').length < 40) throw new Error(T('error.importado_vacio'));
} else if (!cv.name || !cv.sections.length) {
  throw new Error(T('error.leer_cv', { archivo: origenCv }));
}
// Recién instalado, cv_maestro.md es una copia del CV de ejemplo: que nadie termine mandando el CV de Juana.
// Subiendo cv_ejemplo.md a mano sí se puede, para probar.
if (!e.md && ['adaptar', 'traducir'].includes(e.modo) && /^JUANA EJEMPLO/i.test(cv.name)) throw new Error(T('error.cv_ejemplo'));
// Texto fuente sin comentarios HTML (la lista NO_TENGO no cuenta como hecho)
const fuenteTexto = md.replace(/^\ufeff/, '').replace(/<!--[\s\S]*?-->/g, '');
return [{ json: { modo: e.modo, cvBase: cv, noTengo, fuenteTexto, origenCv } }];
