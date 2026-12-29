// Respuesta de scripts/postulaciones.js: { ok, postulaciones, avisos } o el motivo del error.
const r = $input.first().json;
/*TEXTOS*/
const T = textosDe($('Validar postulación').first().json.lang);
let j;
try {
  j = JSON.parse(r.stdout);
} catch (e) {
  throw new Error(T('postu.error_leer', { motivo: String(r.stderr || r.stdout || T('error.sin_respuesta')).slice(0, 300) }));
}
if (!j.ok) throw new Error(j.message);
return [{ json: j }];
