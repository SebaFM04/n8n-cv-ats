// Revisa que se hayan escrito todos los archivos de la corrida antes de generar el PDF y el DOCX.
// "Guardar cv.json e informe.md" escribe varios y sigue aunque uno falle: sin este control, la página recibiría un "listo" con archivos de menos.
/*TEXTOS*/
const T = textosDe($('Obtener entradas').first().json.lang);
const fallo = $input.all().find(x => x.json.error);
if (fallo) throw new Error(T('error.guardar_archivos', { motivo: String(fallo.json.error.message || fallo.json.error).slice(0, 300) }));
return $input.all();
