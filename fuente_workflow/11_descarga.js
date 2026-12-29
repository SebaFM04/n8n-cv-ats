// Lee la salida de scripts/descargar_pagina.js y deja las entradas con el HTML de la oferta.
const r = $input.first().json;
const e = $('Obtener entradas').first().json;
/*TEXTOS*/
const T = textosDe(e.lang);
let salida;
try {
  salida = JSON.parse(String(r.stdout || '').trim());
} catch (e) {
  throw new Error(T('descarga.error', { motivo: String(r.stderr || r.stdout || T('error.sin_respuesta')).slice(0, 300) }));
}
if (!salida.ok) throw new Error(salida.message);
return [{ json: { ...e, html: salida.html, metodoDescarga: salida.metodo, avisosDescarga: salida.avisos || [] } }];
