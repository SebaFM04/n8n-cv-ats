// Prueba los nodos de entrada del flujo sin n8n ni Claude: qué oferta y qué CV se usan, y cuándo hay que frenar.
// Uso: node pruebas/probar_nodos.js
const fs = require('fs');
const path = require('path');
const { correrNodo, RAIZ } = require('./correr_nodo.js');

let fallas = 0;
const ver = (nombre, ok, detalle = '') => { console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : ' ' + detalle}`); if (!ok) fallas++; };
const error = async p => { try { await p; return ''; } catch (e) { return e.message; } };

const JUANA = fs.readFileSync(path.join(RAIZ, 'cv_ejemplo.md'), 'utf8');
const OTRO = JUANA.replace('JUANA EJEMPLO PÉREZ', 'ANA PRUEBA');
const entradas = (body, binarios) => correrNodo('Obtener entradas', { json: { body }, binarios });
const fuente = (modo, md, maestro) => correrNodo('Preparar CV fuente',
  { binarios: { data: { fileName: 'cv_maestro.md', texto: maestro } }, nodos: { 'Obtener entradas': { modo, md, mdNombre: md ? 'cv.md' : '' } } });

(async () => {
  let r = await entradas({ modo: 'adaptar', url: 'https://jobs.lever.co/x/1' });
  ver('con URL sola, la descarga', !!r.json.comandoDescarga && r.json.origen === 'URL');
  r = await entradas({ modo: 'adaptar', url: 'https://jobs.lever.co/x/1' }, { oferta: { fileName: 'a.html', texto: '<html>hola</html>' } });
  ver('con página guardada, no descarga', !r.json.comandoDescarga && r.json.html.includes('hola'));
  ver('sin oferta, avisa', /Pegá la URL/.test(await error(entradas({ modo: 'detectar' }))));
  ver('una URL rara se rechaza', /http/.test(await error(entradas({ modo: 'detectar', url: 'file:///c:/x' }))));

  for (const modo of ['adaptar', 'traducir'])
    ver(`${modo} con el CV de ejemplo como maestro se frena`, /Juana Ejemplo/.test(await error(fuente(modo, '', JUANA))));
  ver('adaptar con tu CV sigue', !(await error(fuente('adaptar', '', OTRO))));
  ver('subir cv_ejemplo.md a mano para probar sigue', !(await error(fuente('adaptar', JUANA, OTRO))));
  ver('convertir el CV de ejemplo sigue', !(await error(fuente('convertir', '', JUANA))));

  const maestro = texto => correrNodo('CV para el editor', { binarios: { data: { fileName: 'cv_maestro.md', texto } } });
  ver('el editor avisa que es el CV de ejemplo', (await maestro(JUANA)).json.ejemplo === true);
  ver('el editor no avisa con otro CV', (await maestro(OTRO)).json.ejemplo === false);

  console.log(fallas ? `${fallas} falla(s)` : 'Todo OK');
  process.exit(fallas ? 1 : 0);
})();
