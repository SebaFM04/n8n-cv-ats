// Convierte la salida de scripts/claude_code.js al mismo formato que devuelve la API, para "Validar respuesta de Claude".
const r = $input.first().json;
/*TEXTOS*/
const T = textosDe($('Obtener entradas').first().json.lang);
let salida;
try {
  salida = JSON.parse(String(r.stdout || '').trim());
} catch (e) {
  throw new Error(T('error.cc_respuesta', { motivo: String(r.stdout || r.stderr || '').slice(0, 300) }));
}
if (!salida.ok) throw new Error(salida.message);
return [{ json: { content: [{ type: 'text', text: salida.texto }], motor: 'claude_code', costo_usd: salida.costo_usd } }];
