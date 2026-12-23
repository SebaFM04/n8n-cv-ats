// Devuelve el CV maestro para el editor de la página. Si todavía no existe, manda el de ejemplo.
/*TEXTOS*/
/*TOKEN*/
validarToken($('Pedido del CV maestro').first().json);
const item = $input.first();
const md = (await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8');
const existe = /cv_maestro\.md$/i.test(String((item.binary && item.binary.data && item.binary.data.fileName) || ''));
// El instalador copia el CV de ejemplo como cv_maestro.md: el archivo existe, pero todavía no es tuyo
const ejemplo = /^#\s+JUANA EJEMPLO/im.test(md);
return [{ json: { ok: true, existe, ejemplo, md } }];
