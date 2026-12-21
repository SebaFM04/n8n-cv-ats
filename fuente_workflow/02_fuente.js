// Elige el CV fuente: el .md subido en el formulario o, si no hay, cv_maestro.md de la carpeta.
const e = $('Obtener entradas').first().json;
let md = e.md;
let origenCv = e.mdNombre ? `archivo subido (${e.mdNombre})` : '';
if (!md) {
  md = (await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8');
  origenCv = 'cv_maestro.md';
}

/*PARSER*/

const { cv, noTengo } = mdACv(md);
// "Ordenar con Claude" recibe el texto crudo de un CV importado: no tiene formato todavía
if (e.modo === 'ordenar') {
  if (md.replace(/\s/g, '').length < 40) throw new Error('El CV importado casi no tiene texto.');
} else if (!cv.name || !cv.sections.length) {
  throw new Error(`No pude leer el CV de ${origenCv}: tiene que empezar con "# Nombre" y tener secciones "## TITULO".`);
}
// Texto fuente sin comentarios HTML (la lista NO_TENGO no cuenta como hecho)
const fuenteTexto = md.replace(/<!--[\s\S]*?-->/g, '');
return [{ json: { modo: e.modo, cvBase: cv, noTengo, fuenteTexto, origenCv } }];
