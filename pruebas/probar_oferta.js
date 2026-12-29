// Captura qué lee hoy 03_ats.js de una oferta: puesto, empresa, ubicación, descripción, idioma, avisos y nombre de la carpeta.
// Qué ATS es lo mira probar_ats.js; las órdenes escondidas, probar_inyeccion.js; la comparación con la extensión, probar_extension.js.
// Uso: node pruebas/probar_oferta.js
const { correrNodo } = require('./correr_nodo.js');
const { ANA } = require('./correr_flujo.js');
const { ver, iguales, fin } = require('./comprobar.js');

const TEXTO = 'Buscamos una persona para desarrollar en C# y .NET, con SQL Server y Git, en un equipo que recién empieza. '
  .repeat(12)
  .trim();
const pagina = (cabeza, cuerpo = `<p>${TEXTO}</p>`) => `<html><head>${cabeza}</head><body>${cuerpo}</body></html>`;
const datos = x => `<script type="application/ld+json">${typeof x === 'string' ? x : JSON.stringify(x)}</script>`;
const PUESTO = { '@type': 'JobPosting', title: 'Dev Jr', description: `<p>${TEXTO}</p>`, hiringOrganization: { name: 'Acme SA' } };

const leer = async (html, entrada = {}) =>
  (
    await correrNodo('Detectar ATS y extraer oferta', {
      nodos: {
        'Obtener entradas': { proyecto: 'C:/x', html, url: 'https://empleos.com/oferta/7', modo: 'detectar', lang: 'es', ...entrada },
        'Preparar CV fuente': { fuenteTexto: ANA },
      },
    })
  ).json;
const oferta = async (html, entrada) => (await leer(html, entrada)).oferta;
const conPuesto = async extra => oferta(pagina('<title>Dev Jr</title>' + datos({ ...PUESTO, ...extra })));

(async () => {
  // ---------- Con datos estructurados
  let o = await leer(pagina('<title>Dev Jr - Acme</title>' + datos({ ...PUESTO, employmentType: 'FULL_TIME' })));
  iguales('datos: lee puesto, empresa, tipo y descripción', o.oferta, {
    titulo: 'Dev Jr',
    empresa: 'Acme SA',
    ubicacion: '',
    tipo: 'FULL_TIME',
    descripcion: TEXTO,
  });
  iguales('datos: completa, sin avisos', o.avisos, []);
  iguales(
    'datos: la carpeta y el archivo llevan la empresa',
    [o.carpeta.replace(/\d{4}-\d{2}-\d{2}_\d{6}/, 'SELLO'), o.base],
    ['C:/x/salidas/SELLO_Acme_SA_Dev_Jr', 'CV_Acme_SA'],
  );
  iguales('datos: los tags del título se sacan', (await conPuesto({ title: '<b>Dev</b> &amp; QA' })).titulo, 'Dev & QA');
  const lugar = (ciudad, pais) => ({ address: { addressLocality: ciudad, addressCountry: pais } });
  iguales('datos: ubicación', (await conPuesto({ jobLocation: lugar('CABA', 'AR') })).ubicacion, 'CABA, AR');
  iguales(
    'datos: varias ubicaciones',
    (await conPuesto({ jobLocation: [lugar('CABA', 'AR'), lugar('Rosario', 'AR')] })).ubicacion,
    'CABA, AR / Rosario, AR',
  );
  iguales('datos: ubicación sin dirección', (await conPuesto({ jobLocation: {} })).ubicacion, '');
  iguales('datos: la dirección como texto', (await conPuesto({ jobLocation: { address: 'CABA' } })).ubicacion, 'CABA');
  iguales(
    'datos: el país puede venir como objeto',
    (await conPuesto({ jobLocation: lugar('CABA', { '@type': 'Country', name: 'Argentina' }) })).ubicacion,
    'CABA, Argentina',
  );
  iguales(
    'datos: una ubicación vacía no molesta',
    (await conPuesto({ jobLocation: [null, { address: null }, lugar('CABA', 'AR')] })).ubicacion,
    'CABA, AR',
  );
  iguales(
    'datos: si están rotos, sigue con los que andan',
    (await oferta(pagina(datos('{ esto no') + datos('null') + datos(PUESTO)))).titulo,
    'Dev Jr',
  );
  iguales(
    'datos: con dos ofertas en la página toma la primera',
    (await oferta(pagina(datos([{ ...PUESTO, title: 'Otro puesto' }, PUESTO])))).titulo,
    'Otro puesto',
  );
  o = await leer(pagina('<title>QA Senior</title>' + datos(PUESTO)));
  ver(
    'datos: avisa si el título de la página dice otra cosa',
    o.avisos.length === 1 && /QA Senior.*Dev Jr/.test(o.avisos[0]),
    JSON.stringify(o.avisos),
  );
  o = await leer(pagina('<title>Dev Jr</title>' + datos({ ...PUESTO, description: 'Muy corta.' }), '<p>Texto de la página</p>'));
  iguales(
    'datos: si la descripción es corta suma el texto de la página',
    o.oferta.descripcion,
    'Muy corta.\n\n--- Texto de la página ---\nTexto de la página',
  );
  ver('datos: y avisa que hay poco texto', o.avisos.length === 1, JSON.stringify(o.avisos));

  // ---------- Sin datos estructurados
  o = await leer(pagina('<title>Dev Jr - Acme | Empleos</title>'));
  iguales('sin datos: el puesto sale del título de la página', [o.oferta.titulo, o.oferta.empresa], ['Dev Jr - Acme | Empleos', '']);
  iguales('sin datos: la carpeta usa la primera parte del título', o.carpeta.slice(-15), '_Empresa_Dev_Jr');
  ver('sin datos: avisa que leyó el texto visible', o.avisos.length === 1 && /JobPosting/.test(o.avisos[0]), JSON.stringify(o.avisos));
  const etiqueta = (n, v) => `<meta property="${n}" content="${v}">`;
  o = await leer(pagina('<title>x</title>' + etiqueta('og:title', 'Dev Jr') + etiqueta('og:site_name', 'Acme')));
  iguales('sin datos: usa las etiquetas og', [o.oferta.titulo, o.oferta.empresa], ['Dev Jr', 'Acme']);
  iguales('etiquetas og: un apóstrofo no corta el nombre', (await oferta(pagina(etiqueta('og:site_name', "L'Oréal")))).empresa, "L'Oréal");
  iguales(
    'etiquetas og: el nombre del portal no es la empresa',
    (await oferta(pagina(etiqueta('og:site_name', 'Get on Board')))).empresa,
    '',
  );
  for (const m of [
    '<meta content="Acme" property="og:site_name">',
    "<META name='og:site_name' content='Acme' />",
    '<meta property=og:site_name content=Acme>',
    '<meta property="og:site_name" content=""><meta property="og:site_name" content="Acme">',
  ])
    iguales(`etiquetas og: ${m}`, (await oferta(pagina(m))).empresa, 'Acme');
  o = await leer('');
  iguales('una página vacía no corta', [o.oferta.titulo, o.oferta.descripcion.replace(/\s+/g, ' ')], ['', '--- Texto de la página ---']);

  // ---------- Largo
  const largo = 'Una frase del aviso que ocupa lugar. '.repeat(600);
  o = await leer('', { avisoTexto: largo });
  ver(
    'texto pegado muy largo: corta en 15.000 y avisa',
    o.oferta.descripcion.length === 15000 && o.avisos.some(a => /larg|15/.test(a)),
    JSON.stringify(o.avisos),
  );
  o = await leer(pagina('<title>Dev Jr</title>' + datos({ ...PUESTO, description: largo })));
  iguales(
    'una página muy larga también se corta y avisa',
    [o.oferta.descripcion.length, o.avisos.length, /15/.test(o.avisos[0])],
    [15000, 1, true],
  );

  // ---------- Idioma del CV
  const EN = 'We are looking for a developer to join our team and build web services with C# and SQL Server for our customers. '.repeat(8);
  const idioma = async (descripcion, elegido) =>
    (await leer(pagina(datos({ ...PUESTO, title: 'Dev', description: descripcion })), { idioma: elegido })).idioma;
  iguales('idioma: en automático es el del aviso', await idioma(EN, 'auto'), { aviso: 'en', fuente: 'es', elegido: 'auto', cv: 'en' });
  iguales('idioma: el elegido manda', await idioma(EN, 'es'), { aviso: 'en', fuente: 'es', elegido: 'es', cv: 'es' });
  iguales('idioma: si no se sabe, el de tu CV', (await leer('', { avisoTexto: 'C#, .NET, SQL Server' })).idioma, {
    aviso: '',
    fuente: 'es',
    elegido: 'auto',
    cv: 'es',
  });

  fin();
})();
