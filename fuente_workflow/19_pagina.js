// Prepara la página: solo responde si se abre desde esta PC, y le agrega el tema elegido y la clave local que después mandan todos los pedidos.
/*TOKEN*/
// Un dominio ajeno que apunte a 127.0.0.1 (DNS rebinding) llega con su propio Host
const host = String(($('Página web').first().json.headers || {}).host || '');
if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) throw new Error('Abrí la página desde http://localhost:5678/webhook/cv');
// "Leer página" trae index.html y, si existe, preferencias.json (lo escribe 22_tema.js)
const leidos = $input.all();
const leer = async nombre => {
  const i = leidos.findIndex(x => x.binary.data.fileName === nombre);
  return i < 0 ? '' : (await this.helpers.getBinaryDataBuffer(i, 'data')).toString('utf8');
};
let tema = 'auto';
try { tema = JSON.parse(await leer('preferencias.json')).tema; } catch (e) { /* sin archivo o roto: sigue a Windows */ }
if (!['claro', 'oscuro'].includes(tema)) tema = 'auto';
const html = (await leer('index.html')).replace('__TEMA__', tema).replace('__TOKEN__', TOKEN_LOCAL);
return [{ json: {}, binary: { data: await this.helpers.prepareBinaryData(Buffer.from(html, 'utf8'), 'index.html', 'text/html') } }];
