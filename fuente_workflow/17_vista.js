// Suma a la respuesta las páginas de la vista previa (PNG) que generó render.bat con scripts\vista_pdf.py.
// La salida trae "PAGINAS: n"; si falta pypdfium2 es 0 y la página muestra solo las descargas.
const u = $('Unificar').first().json;
const r = $input.first().json;
const n = Number((String(r.stdout || '').match(/PAGINAS:\s*(\d+)/) || [])[1] || 0);
const paginas = Array.from({ length: Math.min(n, 10) }, (_, i) => `${u.base}_p${i + 1}.png`);
return [{ json: { respuesta: { ...u.respuesta, archivos: { ...u.respuesta.archivos, paginas } } } }];
