// Devuelve el CV maestro para el editor de la página. Si todavía no existe, manda el de ejemplo.
const item = $input.first();
const md = (await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8');
const existe = /cv_maestro\.md$/i.test(String((item.binary && item.binary.data && item.binary.data.fileName) || ''));
return [{ json: { ok: true, existe, md } }];
