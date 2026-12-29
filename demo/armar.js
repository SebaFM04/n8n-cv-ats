// Arma la demo web (una sola página, sin pedidos a ningún lado) con el código real del proyecto: scripts\, los estilos y las
// tarjetas de la página (carpeta web), el banco de trampas y el CV de ejemplo. Así la demo muestra siempre lo mismo que hace el flujo.
// Uso: node demo/armar.js [carpeta de salida]   (por defecto _site)
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const leer = ruta => fs.readFileSync(path.join(RAIZ, ruta), 'utf8').replace(/\r\n/g, '\n');
const { catalogos } = require('../scripts/textos_node.js');
const { clavesDe } = require('../scripts/idiomas.js');
const web = require('../scripts/pagina.js').leerPagina().replace(/\r\n/g, '\n');

// Cada script queda en su propia función, con sus nombres aislados
// Lo de comunes.js lo traen con require, que en el navegador no existe: va una sola vez, al principio del motor
const sinRequire = ruta => leer(ruta).replace(/^const \{.*\} = require\('\.\/comunes\.js'\);\n/m, '');
const modulo = ruta => `(() => { const module = { exports: {} };\n${sinRequire(ruta)}\nreturn module.exports; })()`;
// Este pide T en cada llamada: acá no se puede leer idiomas/ del disco, como hace al usarlo desde Node
const validador = `(() => { ${sinRequire('scripts/validador.js').replace(/\nif \(typeof module[^]*$/, '')}\nreturn { validarCv }; })()`;
// Las tarjetas de resultados son las de la página real: si cambian de nombre, esto corta y avisa
const funcion = nombre => {
  const m = web.match(new RegExp(`^function ${nombre}\\([\\s\\S]*?^}$`, 'm')) || web.match(new RegExp(`^const ${nombre} = .*;$`, 'm'));
  if (!m) throw new Error(`No encontré "${nombre}" en la carpeta web`);
  return m[0];
};
const estilos = web.match(/<style>([\s\S]*?)<\/style>/)[1];

const datos = { md: leer('cv_ejemplo.md'), aviso: leer('demo/aviso.txt').trim(), adaptado: JSON.parse(leer('demo/cv_adaptado.json')) };
const motor = `
const { sinAcentos, esNegrita, esItalica, fechasDe, fechasDeEstudio, ES_CONTACTO, esContacto } = ${modulo('scripts/comunes.js')};
const { mdACv } = ${modulo('scripts/md_parser.js')};
const { cobertura, terminosEn, textoDeCv } = ${modulo('scripts/cobertura.js')};
const { validarCv } = ${validador};
const { aMarkdown, aTexto } = ${modulo('scripts/cv_a_texto.js')};
const { TRAMPAS, LEGITIMOS, LIMITES, aplicar } = ${modulo('pruebas/trampas.js')};
const DATOS = ${JSON.stringify(datos).replace(/</g, '\\u003c')};
const { cv: cvBase, noTengo } = mdACv(DATOS.md);
const fuenteTexto = DATOS.md.replace(/<!--[\\s\\S]*?-->/g, '');
const controlar = (cv, idioma = 'es', oferta = '') => validarCv({ cv, cvBase, fuenteTexto, oferta, noTengo, lang: idioma, langFuente: 'es', terminosEn, textoDeCv, T });
`;

// Antes de publicar: el ejemplo grabado no tiene nada inventado y las trampas saltan
vm.runInNewContext(
  `const Textos = ${modulo('scripts/textos.js')};
const T = Textos.crear(${JSON.stringify(catalogos())}, 'es');
${motor}
if (controlar(DATOS.adaptado, 'es', DATOS.aviso).rojas) throw new Error('El ejemplo grabado tiene alertas rojas');
for (const t of TRAMPAS) {
  const r = controlar(aplicar(t, cvBase), t.idioma);
  if (t.id !== 'keywords' && !(r.rojas + r.amarillas + r.corregidos.length + r.sacados.length)) throw new Error('La demo no detecta: ' + t.id);
}`,
  { console },
);

const plantilla = leer('demo/plantilla.html');
const tarjetas = ['esc', 'lista', 'bloqueCobertura', 'bloqueControl', 'bloqueCambios'].map(funcion).join('\n');
// Todos los idiomas, con los textos que usa la demo y nada más
const textos = Object.fromEntries(
  Object.entries(catalogos()).map(([c, t]) => {
    const usa = clavesDe(plantilla + motor + tarjetas, Object.keys(t));
    return [c, Object.fromEntries(Object.entries(t).filter(([k]) => usa.has(k)))];
  }),
);

const pagina = plantilla
  .replace('/*ESTILOS*/', () => estilos)
  .replace('/*MOTOR*/', () => motor)
  .replace('/*TARJETAS*/', () => tarjetas)
  .replace(
    '/*TEXTOS*/',
    () => `const Textos = ${modulo('scripts/textos.js')};\nconst CATALOGOS = ${JSON.stringify(textos).replace(/</g, '\\u003c')};`,
  );
const salida = path.resolve(process.argv[2] || path.join(RAIZ, '_site'));
fs.mkdirSync(salida, { recursive: true });
fs.writeFileSync(path.join(salida, 'index.html'), pagina);
console.log(`Demo lista: ${path.join(salida, 'index.html')} (${Math.round(pagina.length / 1024)} KB)`);
