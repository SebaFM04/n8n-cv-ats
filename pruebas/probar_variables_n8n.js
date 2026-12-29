// iniciar_n8n.bat, instalar.ps1 y actualizar.ps1 le pasan a n8n las mismas variables. Van repetidas a propósito: cada uno tiene que andar solo,
// también con una actualización a medias. Esta prueba avisa si dejan de decir lo mismo: con un valor distinto, el flow se importa con una
// configuración y corre con otra.
const fs = require('fs');
const path = require('path');
const { ver, iguales, fin } = require('./comprobar.js');

const leer = archivo => fs.readFileSync(path.join(__dirname, '..', archivo), 'utf8');
const COMUNES = ['NODES_EXCLUDE', 'N8N_RESTRICT_FILE_ACCESS_TO', 'N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS', 'N8N_DIAGNOSTICS_ENABLED'];
// La carpeta del programa se escribe distinto en cada lenguaje
const valor = v =>
  v
    .trim()
    .replace(/^'(.*)'$/, '$1')
    .replace(/^(%PROJ%|\$Proj)$/, '<carpeta>');

const deBat = Object.fromEntries([...leer('iniciar_n8n.bat').matchAll(/^set "(N\w+)=(.*)"/gm)].map(m => [m[1], valor(m[2])]));
for (const x of COMUNES) ver(`iniciar_n8n.bat define ${x}`, x in deBat);
const esperado = COMUNES.map(x => [x, deBat[x]]);

for (const archivo of ['instalar.ps1', 'actualizar.ps1']) {
  const suyas = [...leer(archivo).matchAll(/^\s*\$env:(N(?:8N|ODES)_\w+) = (.+)$/gm)].map(m => [m[1], valor(m[2])]);
  iguales(`${archivo} usa las mismas que iniciar_n8n.bat`, suyas, esperado);
}
fin();
