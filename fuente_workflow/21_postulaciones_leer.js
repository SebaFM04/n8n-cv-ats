// Respuesta de scripts/postulaciones.js: { ok, postulaciones, avisos } o el motivo del error.
const r = $input.first().json;
let j;
try { j = JSON.parse(r.stdout); } catch (e) { throw new Error(`No pude leer tus postulaciones: ${String(r.stderr || r.stdout || 'sin respuesta').slice(0, 300)}`); }
if (!j.ok) throw new Error(j.message);
return [{ json: j }];
