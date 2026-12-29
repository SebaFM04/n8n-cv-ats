// El modelo del editor "Mi CV", sacado de la página: web/modelo_cv.js, que usa la regla de scripts/comunes.js.
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const leer = (...ruta) => fs.readFileSync(path.join(RAIZ, ...ruta), 'utf8');

module.exports = { ModeloCv: new Function(`${leer('scripts', 'comunes.js')}\n${leer('web', 'modelo_cv.js')}\nreturn ModeloCv;`)() };
