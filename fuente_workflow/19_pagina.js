// Prepara la página: solo responde si se abre desde esta PC, y le agrega las traducciones, el tema y el idioma elegidos y la clave local que después mandan todos los pedidos.
/*TEXTOS*/
/*TOKEN*/
// Un dominio ajeno que apunte a 127.0.0.1 (DNS rebinding) llega con su propio Host
const cabeceras = $('Página web').first().json.headers || {};
const host = String(cabeceras.host || '');
if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host))
  throw new Error(
    textosDe(
      Textos.elegir(
        String(cabeceras['accept-language'] || 'es')
          .split(',')
          .map(x => x.split(';')[0].trim()),
        Object.keys(CATALOGOS),
      ),
    )('error.host'),
  );
// "Leer página" trae la carpeta web, textos.js, comunes.js, un archivo por idioma y, si existe, preferencias.json (lo escribe 22_tema.js)
const leidos = $input.all();
const leer = async i => (i < 0 ? '' : (await this.helpers.getBinaryDataBuffer(i, 'data')).toString('utf8').replace(/^\ufeff/, ''));
const buscar = nombre => leidos.findIndex(x => x.binary.data.fileName === nombre);
let preferencias = {};
try {
  preferencias = JSON.parse(await leer(buscar('preferencias.json'))) || {};
} catch {
  /* sin archivo o roto: tema de Windows e idioma del navegador */
}
const tema = ['claro', 'oscuro'].includes(preferencias.tema) ? preferencias.tema : 'auto';
// Los idiomas se leen en cada apertura: al editar uno alcanza con recargar. Un archivo roto se saltea
const idiomas = {};
for (let i = 0; i < leidos.length; i++) {
  const codigo = (String(leidos[i].binary.data.fileName).match(/^([a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?)\.json$/) || [])[1];
  if (codigo)
    try {
      idiomas[codigo] = JSON.parse(await leer(i));
    } catch {
      /* node scripts/idiomas.js revisar dice qué tiene mal */
    }
}
const idioma = Object.keys(idiomas).includes(preferencias.idioma) ? preferencias.idioma : 'auto';
const poner = {
  __TEMA__: tema,
  __IDIOMA__: idioma,
  __TOKEN__: TOKEN_LOCAL,
  __TEXTOS_JS__: await leer(buscar('textos.js')),
  __COMUNES_JS__: await leer(buscar('comunes.js')),
  __IDIOMAS__: JSON.stringify(idiomas).replace(/</g, '\\u003c'),
};
// index.html dice con __WEB_<archivo>__ dónde va cada pedazo de la carpeta web (scripts/pagina.js hace lo mismo). Van primero, porque
// adentro tienen los otros marcadores. Si falta uno queda el marcador, y la página avisa que hay que reiniciar el programa
const pedazos = {};
for (let i = 0; i < leidos.length; i++) pedazos[`__WEB_${leidos[i].binary.data.fileName}__`] = i;
let entera = await leer(buscar('index.html'));
for (const k of entera.match(/__WEB_[a-z_]+\.(?:js|css)__/g) || [])
  if (k in pedazos) {
    const pedazo = (await leer(pedazos[k])).replace(/\r?\n$/, '');
    entera = entera.replace(k, () => pedazo);
  }
const html = entera.replace(/__(?:TEMA|IDIOMA|TOKEN|TEXTOS_JS|COMUNES_JS|IDIOMAS)__/g, k => poner[k]);
return [{ json: {}, binary: { data: await this.helpers.prepareBinaryData(Buffer.from(html, 'utf8'), 'index.html', 'text/html') } }];
