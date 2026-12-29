// Guarda el tema y el idioma elegidos en la página (multipart: tema = auto | claro | oscuro, idioma = auto | es | en | ...) en preferencias.json.
// Va en un archivo porque n8n muestra la página en un sandbox sin almacenamiento del navegador. Lo lee "Preparar página" (19).
const config = { proyecto: '__CARPETA_PROYECTO__' };
/*TEXTOS*/
/*TOKEN*/
const pedido = $input.first().json;
const T = validarToken(pedido);
const tema = String((pedido.body || {}).tema || '');
if (!['auto', 'claro', 'oscuro'].includes(tema)) throw new Error(T('error.tema'));
const idioma = String((pedido.body || {}).idioma || 'auto');
if (!/^(auto|[a-z]{2,3}(-[A-Za-z0-9]{2,8})?)$/.test(idioma)) throw new Error(T('error.idioma'));
const binary = {
  data: await this.helpers.prepareBinaryData(
    Buffer.from(JSON.stringify({ tema, idioma }, null, 2) + '\n', 'utf8'),
    'preferencias.json',
    'application/json',
  ),
};
return [{ json: { ruta: `${config.proyecto.replace(/[\\/]+$/, '')}/preferencias.json`, tema, idioma }, binary }];
