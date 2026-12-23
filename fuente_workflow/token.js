// Clave local: assemble.py crea token_local.txt en cada PC y la pone acá. La página la recibe al abrirse y la manda en cada pedido (?t=).
// Sin esto, cualquier otra web abierta en el navegador podría leer o pisar el CV mientras n8n está prendido.
const TOKEN_LOCAL = '__TOKEN_LOCAL__';
// Devuelve T, con los textos en el idioma de la página (&lang=, ver textos.js). Sin idioma, español.
function validarToken(pedido) {
  const T = textosDe(((pedido || {}).query || {}).lang);
  if (String(((pedido || {}).query || {}).t || '') !== TOKEN_LOCAL)
    throw new Error(T('error.token'));
  return T;
}
