// Devuelve la lista propia de ATS (ats_propios.json) y los nombres de los que ya reconoce el detector.
/*ATS*/

let propios = [];
let aviso = '';
try {
  const it = $input.first();
  if (it.binary && it.binary.data) propios = JSON.parse((await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8'));
} catch (e) {
  aviso = `ats_propios.json tiene un error: ${String(e.message).slice(0, 120)}. Si guardás un ATS nuevo, el archivo se rehace.`;
}
return [{ json: { ok: true, propios: normalizarPropios(propios).map(({ nombre, dominios, tips }) => ({ nombre, dominios, tips })),
  conocidos: ATS_LISTA.map(a => a.nombre), aviso } }];
