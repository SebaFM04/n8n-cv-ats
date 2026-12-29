// La página está partida en archivos: web/index.html tiene el HTML y, donde va cada pedazo, un renglón __WEB_<archivo>__ con su nombre.
// Los junta el nodo "Preparar página" (fuente_workflow/19_pagina.js) cuando la sirve. Esto hace lo mismo para la demo, el linter, las pruebas
// y scripts/idiomas.js, que no pasan por n8n. Al navegador le llega siempre una sola página.
const fs = require('fs');
const path = require('path');

const WEB = path.join(__dirname, '..', 'web');
const PEDAZO = /__WEB_([a-z_]+\.(?:js|css))__/g;
const leer = nombre => fs.readFileSync(path.join(WEB, nombre), 'utf8').replace(/^\ufeff/, '');
// El último fin de línea ya lo pone index.html
const leerPedazo = nombre => leer(nombre).replace(/\r?\n$/, '');

// La página entera, todavía sin los textos, la clave ni lo que elige cada uno
const leerPagina = () => leer('index.html').replace(PEDAZO, (_, nombre) => leerPedazo(nombre));

module.exports = { leerPagina, leerPedazo, PEDAZO };
