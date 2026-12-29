// El modelo del editor "Mi CV", sacado de la página: el <script id="modelo-cv"> de web/index.html, que usa la regla de scripts/comunes.js.
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(RAIZ, 'web', 'index.html'), 'utf8');
const codigo = (html.match(/<script id="modelo-cv">([\s\S]*?)<\/script>/) || [])[1];
if (!codigo) throw new Error('No encontré <script id="modelo-cv"> en web/index.html');
const comunes = fs.readFileSync(path.join(RAIZ, 'scripts', 'comunes.js'), 'utf8');

module.exports = { ModeloCv: new Function(`${comunes}\n${codigo}\nreturn ModeloCv;`)() };
