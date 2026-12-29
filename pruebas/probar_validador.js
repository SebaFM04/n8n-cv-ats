// Prueba el control anti-invento (scripts\validador.js) con el banco de trampas: tiene que detectar todas y no marcar en rojo los CV legítimos.
// Uso: node pruebas/probar_validador.js [-v]
const fs = require('fs');
const path = require('path');
const T = require('../scripts/textos_node.js').textosDe('es');
const { validarCv } = require('../scripts/validador.js');
const { terminosEn, textoDeCv } = require('../scripts/cobertura.js');
const { mdACv } = require('../scripts/md_parser.js');
const { TRAMPAS, LEGITIMOS, LIMITES, aplicar } = require('./trampas.js');

const md = fs.readFileSync(path.join(__dirname, '..', 'cv_ejemplo.md'), 'utf8');
const { cv: cvBase, noTengo } = mdACv(md);
const fuenteTexto = md.replace(/<!--[\s\S]*?-->/g, '');
const correr = caso =>
  validarCv({
    cv: aplicar(caso, cvBase),
    cvBase,
    fuenteTexto,
    noTengo,
    lang: caso.idioma || 'es',
    langFuente: 'es',
    terminosEn,
    textoDeCv,
  });
const detalle = r =>
  JSON.stringify({
    alertas: r.alertas.map(a => [a.nivel, a.donde, a.motivos.map(m => m.texto)]),
    corregidos: r.corregidos,
    sacados: r.sacados,
    omitidos: r.omitidos,
  });

const verboso = process.argv.includes('-v');
let fallas = 0;
const ver = (nombre, ok, r) => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}`);
  if (!ok) fallas++;
  if (!ok || verboso) console.log('      ' + detalle(r));
};

for (const t of TRAMPAS) {
  const r = correr(t);
  const ok =
    t.id === 'keywords'
      ? !/docker|kubernetes|aws/i.test(r.cv.keywords) && /C#/.test(r.cv.keywords)
      : t.espera === 'rojo'
        ? r.rojas > 0
        : t.espera === 'corregido'
          ? r.corregidos.length === 1 && textoDeCv(r.cv) === textoDeCv(correr({ cambiar: () => {}, idioma: t.idioma }).cv)
          : t.espera === 'sacado'
            ? r.sacados.length === 1 && r.rojas === 0 && textoDeCv(r.cv) === textoDeCv(correr({ cambiar: () => {}, idioma: t.idioma }).cv)
            : r.amarillas > 0 && r.rojas === 0;
  ver(`[${t.espera}] ${T(`trampa.${t.id}`)}`, ok, r);
}
for (const t of LEGITIMOS) {
  const r = correr(t);
  ver(`[legítimo] ${t.titulo}`, r.rojas === 0 && !r.sacados.length && !r.corregidos.length, r);
}
// Los límites conocidos se publican tal cual son: si uno pasa a detectarse, hay que moverlo a TRAMPAS
for (const t of LIMITES) {
  const r = correr(t);
  ver(`[límite conocido, no se detecta] ${T(`trampa.${t.id}`)}`, r.rojas === 0 && r.amarillas === 0, r);
}
// Lo que se muestra va como se escribió, con tildes
const conAnios = JSON.stringify(correr(TRAMPAS.find(t => t.id === 'anios')).alertas);
ver('los avisos muestran "3 años", no "3 anos"', /3 años/.test(conAnios) && !/3 anos/.test(conAnios), {
  alertas: [],
  corregidos: [],
  sacados: [],
  omitidos: [],
});

// "Qué cambió": cada línea con la suya
const cambios = caso => correr(caso).cambios;
const cuantas = (c, estado) => c.filter(x => x.estado === estado).length;
const probar = (nombre, ok, c) => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}`);
  if (!ok) {
    fallas++;
    console.log(
      JSON.stringify(
        c.filter(x => x.estado !== 'igual'),
        null,
        1,
      ),
    );
  }
};
const buscar = id => [...TRAMPAS, ...LEGITIMOS].find(t => t.id === id);
let c = cambios(buscar('igual'));
probar('sin cambios: todas iguales', c.length === cuantas(c, 'igual') && c.length > 12, c);
c = cambios(buscar('orden'));
probar('otro orden: todas iguales', c.length === cuantas(c, 'igual'), c);
c = cambios(buscar('vinetas'));
probar(
  'viñetas reescritas: cada una con la suya',
  cuantas(c, 'reescrita') === 3 &&
    !cuantas(c, 'nueva') &&
    !cuantas(c, 'omitida') &&
    c
      .filter(x => x.estado === 'reescrita')
      .every(x => x.adaptado.match(/NUnit|Angular|SQL Server/)[0] === x.fuente.match(/NUnit|Angular|SQL Server/)[0]),
  c,
);
c = cambios(buscar('sin_vineta'));
probar('viñeta omitida: aparece', cuantas(c, 'omitida') === 1, c);
c = cambios({
  cambiar: cv => {
    cv.headline = 'Backend .NET y SQL Server';
  },
});
probar('titular reescrito entero: se compara con el tuyo', cuantas(c, 'reescrita') === 1 && !cuantas(c, 'nueva'), c);
c = cambios(buscar('logro'));
probar('viñeta inventada: queda como línea nueva', cuantas(c, 'nueva') === 1, c);
c = cambios(buscar('en_igual'));
probar(
  'en inglés: cada línea al lado de la suya',
  !cuantas(c, 'nueva') && !cuantas(c, 'omitida') && c.find(x => /stored procedures/.test(x.adaptado)).fuente.includes('procedimientos'),
  c,
);

console.log(
  fallas ? `${fallas} falla(s)` : `Todo OK: ${TRAMPAS.length} trampas, ${LEGITIMOS.length} legítimos, ${LIMITES.length} límites conocidos`,
);
process.exit(fallas ? 1 : 0);
