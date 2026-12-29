// Devuelve la lista propia de ATS (ats_propios.json) y los nombres de los que ya reconoce el detector.
/*TEXTOS*/
/*ATS*/
/*TOKEN*/
const T = validarToken($('Pedido de la lista de ATS').first().json);

let propios = [];
let aviso = '';
try {
  const it = $input.first();
  if (it.binary && it.binary.data) propios = JSON.parse((await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8'));
} catch (e) {
  aviso = T('mis_ats.archivo_roto', { motivo: String(e.message).slice(0, 120) });
}
// Perfiles para el selector de "Mis ATS" (el portal no se ofrece: es para LinkedIn, Computrabajo y parecidos)
const perfiles = Object.keys(PERFILES)
  .filter(id => id !== 'portal')
  .map(id => perfilDe(id, T))
  .map(({ id, nombre, resumen }) => ({ id, nombre, resumen }));
return [
  {
    json: {
      ok: true,
      propios: normalizarPropios(propios).map(({ nombre, dominios, tips, perfil }) => ({ nombre, dominios, tips, perfil })),
      conocidos: ATS_LISTA.map(a => a.nombre),
      perfiles,
      aviso,
    },
  },
];
