// Lee lo que devolvió importar_cv.py: { ok, md, texto, avisos } o { ok: false, message }.
const r = $input.first().json;
let salida;
try { salida = JSON.parse(String(r.stdout || '').trim().split(/\r?\n/).pop()); }
catch (e) { throw new Error(`No pude convertir el CV: ${String(r.stderr || r.stdout || 'sin respuesta').slice(0, 300)}`); }
if (!salida.ok) throw new Error(salida.message || 'No pude convertir el CV.');
const v = $('Validar CV a importar').first().json;
return [{ json: { ok: true, nombre: v.nombre, formato: v.ext, md: salida.md, texto: salida.texto, avisos: salida.avisos || [] } }];
