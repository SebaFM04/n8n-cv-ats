// Convierte los textos de cv.json e informe.md en archivos para el nodo que los guarda.
const u = $('Unificar').first().json;
const salida = [];
for (const a of u.archivos) {
  const binary = { data: await this.helpers.prepareBinaryData(Buffer.from(a.contenido, 'utf8'), a.nombre, a.mime) };
  salida.push({ json: { ruta: `${u.carpeta}/${a.nombre}` }, binary });
}
return salida;
