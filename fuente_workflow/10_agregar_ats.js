// Agrega, actualiza o borra un ATS de la lista propia (ats_propios.json) desde la página.
// Campos (multipart): accion = agregar | borrar, nombre, dominio, tips (opcional).
const config = { proyecto: '__CARPETA_PROYECTO__' };
/*ATS*/
/*TOKEN*/
validarToken($('Pedido de mi lista de ATS').first().json);

const form = $('Pedido de mi lista de ATS').first().json.body || {};
const accion = String(form.accion || 'agregar').toLowerCase();
const nombre = String(form.nombre || '').replace(/\s+/g, ' ').trim();
const tips = String(form.tips || '').replace(/\s+/g, ' ').trim();
const perfil = PERFILES[form.perfil] && form.perfil !== 'portal' ? form.perfil : 'estandar';

let lista = [];
try {
  const it = $input.first();
  if (it.binary && it.binary.data) lista = JSON.parse((await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8'));
} catch (e) { lista = []; }
lista = normalizarPropios(lista).map(({ nombre, dominios, tips, perfil }) => ({ nombre, dominios, tips, perfil }));
const mismoNombre = a => a.nombre.toLowerCase() === nombre.toLowerCase();

let mensaje;
if (accion === 'borrar') {
  if (!lista.some(mismoNombre)) throw new Error(`"${nombre}" no está en tu lista.`);
  lista = lista.filter(a => !mismoNombre(a));
  mensaje = `Saqué ${nombre} de tu lista.`;
} else {
  // Acepta "dominio.com", "https://jobs.dominio.com/oferta" o "www.dominio.com"
  const crudo = String(form.dominio || '').trim().toLowerCase();
  const partes = partirUrl(/^[a-z]+:\/\//.test(crudo) ? crudo : `https://${crudo}`);
  // Si pegó una URL entera, se guarda el dominio base (jobs.empresa-ats.com -> empresa-ats.com)
  const dominio = !partes ? '' : /[:/]/.test(crudo) ? dominioBase(partes.host) : partes.host;
  if (nombre.length < 2 || nombre.length > 40) throw new Error('El nombre del ATS tiene que tener entre 2 y 40 caracteres.');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(dominio)) throw new Error('Escribí un dominio válido, por ejemplo orbioai.co.');
  if (tips.length > 300) throw new Error('El consejo es muy largo (máximo 300 caracteres).');
  const conocido = buscarEnLista(ATS_LISTA, { host: dominio, ruta: '', query: '' });
  if (conocido) throw new Error(`Ese dominio ya lo reconozco: es ${conocido.nombre}.`);
  const portal = buscarEnLista(PORTALES, { host: dominio, ruta: '', query: '' });
  if (portal) throw new Error(`${dominio} es ${portal.nombre}, un portal de empleo, no un ATS.`);
  if (ignorado(dominio)) throw new Error(`${dominio} es un servicio que usan casi todas las páginas (fuentes, analítica, CDN), no un ATS.`);
  const otro = lista.find(a => !mismoNombre(a) && a.dominios.some(d => hostCoincide(dominio, d) || hostCoincide(d, dominio)));
  if (otro) throw new Error(`${dominio} ya está en tu lista como ${otro.nombre}.`);
  const existente = lista.find(mismoNombre);
  if (existente) {
    if (!existente.dominios.includes(dominio)) existente.dominios.push(dominio);
    if (tips) existente.tips = tips;
    if (form.perfil) existente.perfil = perfil;
    mensaje = `Actualicé ${existente.nombre} en tu lista.`;
  } else {
    lista.push({ nombre, dominios: [dominio], tips, perfil });
    mensaje = `Agregué ${nombre} (${dominio}) a tu lista. La próxima detección lo reconoce.`;
  }
}
lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const binary = { data: await this.helpers.prepareBinaryData(Buffer.from(JSON.stringify(lista, null, 2) + '\n', 'utf8'), 'ats_propios.json', 'application/json') };
return [{ json: { ruta: `${config.proyecto.replace(/[\\/]+$/, '')}/ats_propios.json`, mensaje, propios: lista }, binary }];
