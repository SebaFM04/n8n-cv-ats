// Lee lo que devolvió importar_cv.py: { ok, md, texto, avisos } o { ok: false, message }.
const r = $input.first().json;
const v = $('Validar CV a importar').first().json;
/*TEXTOS*/
const T = textosDe(v.lang);
let salida;
try {
  salida = JSON.parse(
    String(r.stdout || '')
      .trim()
      .split(/\r?\n/)
      .pop(),
  );
} catch (e) {
  throw new Error(T('importar.error_convertir', { motivo: String(r.stderr || r.stdout || T('error.sin_respuesta')).slice(0, 300) }));
}
if (!salida.ok) throw new Error(salida.message || T('importar.error_convertir', { motivo: T('error.sin_respuesta') }));
return [{ json: { ok: true, nombre: v.nombre, formato: v.ext, md: salida.md, texto: salida.texto, avisos: salida.avisos || [] } }];
