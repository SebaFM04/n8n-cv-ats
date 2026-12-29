// Agrega, actualiza o borra un ATS de la lista propia (ats_propios.json) desde la página.
// Campos (multipart): accion = agregar | borrar, nombre, dominio, tips (opcional).
const config = { proyecto: '__CARPETA_PROYECTO__' };
/*TEXTOS*/
/*ATS*/
/*TOKEN*/
const T = validarToken($('Pedido de mi lista de ATS').first().json);

const form = $('Pedido de mi lista de ATS').first().json.body || {};
const accion = String(form.accion || 'agregar').toLowerCase();
const nombre = String(form.nombre || '')
  .replace(/\s+/g, ' ')
  .trim();
const tips = String(form.tips || '')
  .replace(/\s+/g, ' ')
  .trim();
const perfil = PERFILES[form.perfil] && form.perfil !== 'portal' ? form.perfil : 'estandar';

// Si el archivo no existe se empieza una lista nueva. Si está y no se puede leer bien, se frena: guardar encima borraría lo que había
let lista = [];
const leido = $input.first();
try {
  if (leido.binary && leido.binary.data) {
    lista = JSON.parse((await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8'));
    if (!Array.isArray(lista) || normalizarPropios(lista).length !== lista.length) throw new Error(T('mis_ats.otra_forma'));
  } else if (leido.json.error && !/No file\(s\) found/i.test(String(leido.json.error.message || leido.json.error))) {
    throw new Error(String(leido.json.error.message || leido.json.error));
  }
} catch (e) {
  throw new Error(T('mis_ats.no_guarde', { motivo: String(e.message).slice(0, 120) }), { cause: e });
}
lista = normalizarPropios(lista).map(({ nombre, dominios, tips, perfil }) => ({ nombre, dominios, tips, perfil }));
const mismoNombre = a => a.nombre.toLowerCase() === nombre.toLowerCase();

let mensaje;
if (accion === 'borrar') {
  if (!lista.some(mismoNombre)) throw new Error(T('mis_ats.no_esta', { nombre }));
  lista = lista.filter(a => !mismoNombre(a));
  mensaje = T('mis_ats.saque', { nombre });
} else {
  // Acepta "dominio.com", "https://jobs.dominio.com/oferta" o "www.dominio.com"
  const crudo = String(form.dominio || '')
    .trim()
    .toLowerCase();
  const partes = partirUrl(/^[a-z]+:\/\//.test(crudo) ? crudo : `https://${crudo}`);
  // Si pegó una URL entera, se guarda el dominio base (jobs.empresa-ats.com -> empresa-ats.com)
  const dominio = !partes ? '' : /[:/]/.test(crudo) ? dominioBase(partes.host) : partes.host;
  if (nombre.length < 2 || nombre.length > 40) throw new Error(T('mis_ats.largo_nombre'));
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(dominio)) throw new Error(T('mis_ats.dominio_mal'));
  if (tips.length > 300) throw new Error(T('mis_ats.largo_consejo'));
  const conocido = buscarEnLista(ATS_LISTA, { host: dominio, ruta: '', query: '' });
  if (conocido) throw new Error(T('mis_ats.ya_conocido', { nombre: conocido.nombre }));
  const portal = buscarEnLista(PORTALES, { host: dominio, ruta: '', query: '' });
  if (portal) throw new Error(T('mis_ats.es_portal', { dominio, nombre: portal.nombre }));
  if (ignorado(dominio)) throw new Error(T('mis_ats.es_servicio', { dominio }));
  const otro = lista.find(a => !mismoNombre(a) && a.dominios.some(d => hostCoincide(dominio, d) || hostCoincide(d, dominio)));
  if (otro) throw new Error(T('mis_ats.ya_en_lista', { dominio, nombre: otro.nombre }));
  const existente = lista.find(mismoNombre);
  if (existente) {
    if (!existente.dominios.includes(dominio)) existente.dominios.push(dominio);
    if (tips) existente.tips = tips;
    if (form.perfil) existente.perfil = perfil;
    mensaje = T('mis_ats.actualice', { nombre: existente.nombre });
  } else {
    lista.push({ nombre, dominios: [dominio], tips, perfil });
    mensaje = T('mis_ats.agregue', { nombre, dominio });
  }
}
lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const binary = {
  data: await this.helpers.prepareBinaryData(
    Buffer.from(JSON.stringify(lista, null, 2) + '\n', 'utf8'),
    'ats_propios.json',
    'application/json',
  ),
};
return [{ json: { ruta: `${config.proyecto.replace(/[\\/]+$/, '')}/ats_propios.json`, mensaje, propios: lista }, binary }];
