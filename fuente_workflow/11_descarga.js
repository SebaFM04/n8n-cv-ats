// Lee la salida de scripts/descargar_pagina.js y deja las entradas con el HTML de la oferta.
const r = $input.first().json;
let salida;
try { salida = JSON.parse(String(r.stdout || '').trim()); }
catch (e) { throw new Error(`No pude descargar la oferta: ${String(r.stderr || r.stdout || 'sin respuesta').slice(0, 300)}`); }
if (!salida.ok) throw new Error(salida.message);
const e = $('Obtener entradas').first().json;
return [{ json: { ...e, html: salida.html, metodoDescarga: salida.metodo, avisosDescarga: salida.avisos || [] } }];
