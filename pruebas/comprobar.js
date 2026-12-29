// Lo que comparten las pruebas que capturan cómo anda hoy el programa: una línea OK o FALLA por caso, los bugs conocidos y los archivos de
// referencia de pruebas/esperado.
// Si cambiaste algo a propósito, corré la prueba con --actualizar y revisá la diferencia en git antes de commitear.
const fs = require('fs');
const path = require('path');

const ESPERADO = path.join(__dirname, 'esperado');
const ACTUALIZAR = process.argv.includes('--actualizar');
let fallas = 0;

const ver = (nombre, ok, detalle = '') => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${String(detalle).slice(0, 600)}`}`);
  if (!ok) fallas++;
};
const comoTexto = x => (typeof x === 'string' ? x : JSON.stringify(x));
const iguales = (nombre, dio, esperaba) =>
  ver(nombre, comoTexto(dio) === comoTexto(esperaba), `\n      dio      ${comoTexto(dio)}\n      esperaba ${comoTexto(esperaba)}`);

// Algo que hoy anda mal y todavía no se arregló. dio es lo que pasa hoy, no lo que debería pasar.
// Cuando se arregle, esta línea falla: ahí el caso pasa a ver o iguales, con el resultado bueno.
const bug = (nombre, dio, hoy) =>
  ver(
    `BUG CONOCIDO: ${nombre}`,
    comoTexto(dio) === comoTexto(hoy),
    `cambió. Si lo arreglaste, pasalo a una prueba común con el resultado bueno.\n      dio  ${comoTexto(dio)}\n      hasta ahora daba ${comoTexto(hoy)}`,
  );

// Compara con pruebas/esperado/<archivo>. Git puede cambiar el fin de línea al bajar el repo: no cuenta
function referencia(archivo, contenido) {
  const ruta = path.join(ESPERADO, archivo);
  const texto = typeof contenido === 'string' ? contenido : JSON.stringify(contenido, null, 2) + '\n';
  if (ACTUALIZAR) {
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, texto);
    return console.log(`ACTUALIZADO pruebas/esperado/${archivo}`);
  }
  if (!fs.existsSync(ruta)) return ver(`igual a esperado/${archivo}`, false, 'no existe: corré la prueba con --actualizar');
  const antes = fs.readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const ahora = texto.replace(/\r\n/g, '\n').split('\n');
  const n = Array.from({ length: Math.max(antes.length, ahora.length) }).findIndex((_, i) => antes[i] !== ahora[i]);
  ver(
    `igual a esperado/${archivo}`,
    n === -1,
    `renglón ${n + 1}\n      dio      ${String(ahora[n]).slice(0, 250)}\n      esperaba ${String(antes[n]).slice(0, 250)}`,
  );
}

function fin() {
  console.log(fallas ? `\n${fallas} falla(s)` : '\nTodo OK');
  process.exit(fallas ? 1 : 0);
}

module.exports = { ver, iguales, bug, referencia, fin };
