// Clave local: assemble.py crea token_local.txt en cada PC y la pone acá. La página la recibe al abrirse y la manda en cada pedido (?t=).
// Sin esto, cualquier otra web abierta en el navegador podría leer o pisar el CV mientras n8n está prendido.
const TOKEN_LOCAL = '__TOKEN_LOCAL__';
function validarToken(pedido) {
  if (String(((pedido || {}).query || {}).t || '') !== TOKEN_LOCAL)
    throw new Error('El pedido no salió de la página. Recargala con F5 y probá de nuevo.');
}
