// Guarda el tema elegido en la página (multipart: tema = auto | claro | oscuro) en preferencias.json.
// Va en un archivo porque n8n muestra la página en un sandbox sin almacenamiento del navegador. Lo lee "Preparar página" (19).
const config = { proyecto: '__CARPETA_PROYECTO__' };
/*TOKEN*/
const pedido = $input.first().json;
validarToken(pedido);
const tema = String((pedido.body || {}).tema || '');
if (!['auto', 'claro', 'oscuro'].includes(tema)) throw new Error('Tema no válido.');
const binary = { data: await this.helpers.prepareBinaryData(Buffer.from(JSON.stringify({ tema }, null, 2) + '\n', 'utf8'), 'preferencias.json', 'application/json') };
return [{ json: { ruta: `${config.proyecto.replace(/[\\/]+$/, '')}/preferencias.json`, tema }, binary }];
