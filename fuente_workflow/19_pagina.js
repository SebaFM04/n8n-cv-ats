// Prepara la página: solo responde si se abre desde esta PC y le agrega la clave local que después mandan todos los pedidos.
/*TOKEN*/
// Un dominio ajeno que apunte a 127.0.0.1 (DNS rebinding) llega con su propio Host
const host = String(($('Página web').first().json.headers || {}).host || '');
if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) throw new Error('Abrí la página desde http://localhost:5678/webhook/cv');
const html = (await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8').replace('__TOKEN__', TOKEN_LOCAL);
return [{ json: {}, binary: { data: await this.helpers.prepareBinaryData(Buffer.from(html, 'utf8'), 'index.html', 'text/html') } }];
