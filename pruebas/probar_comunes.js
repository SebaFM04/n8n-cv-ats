// Prueba scripts/comunes.js: la hora de las carpetas, las rutas de Windows, los acentos y los estados de las postulaciones.
// Uso: node pruebas/probar_comunes.js
const {
  sinAcentos,
  rutaWindows,
  fechaLocal,
  selloLocal,
  textoDePagina,
  fechasDe,
  fechasDeEstudio,
  esContacto,
  ESTADOS_POSTULACION,
} = require('../scripts/comunes.js');
const { catalogos } = require('../scripts/textos_node.js');
const { correrNodo } = require('./correr_nodo.js');

let fallas = 0;
const ver = (nombre, ok, detalle = '') => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${ok ? '' : `  ${detalle}`}`);
  if (!ok) fallas++;
};

(async () => {
  // A la noche, en Argentina, en Greenwich ya es el día siguiente: tiene que salir la fecha de esta PC
  for (const d of [new Date(2026, 0, 5, 3, 4, 9), new Date(2026, 11, 31, 23, 59, 58)])
    ver(
      `hora de la PC: ${d.toString().slice(0, 24)}`,
      selloLocal(d) === (d.getMonth() ? '2026-12-31_235958' : '2026-01-05_030409') && fechaLocal(d) === selloLocal(d).slice(0, 10),
      selloLocal(d),
    );
  const antes = selloLocal(new Date());
  const guardar = await correrNodo('Validar CV nuevo', { json: { body: { md: '# Ana\n\n## PERFIL\n\nHola.\n' } } });
  const sello = (guardar.json.respaldo.match(/\d{4}-\d{2}-\d{2}_\d{6}/) || [''])[0];
  ver('el respaldo del CV lleva la hora de la PC', sello >= antes && sello <= selloLocal(new Date()), `${antes} ${sello}`);
  ver('el comando del respaldo usa barras de Windows', !/[A-Za-z_]\/[A-Za-z_]/.test(guardar.json.comando), guardar.json.comando);

  ver('saca los acentos', sinAcentos('Ñandú Pérez Müller') === 'Nandu Perez Muller' && sinAcentos(null) === '' && sinAcentos(0) === '0');
  ver('barras de Windows', rutaWindows('C:/a b/c.md') === 'C:\\a b\\c.md');
  const META = '<meta charset="iso-8859-1">';
  for (const [que, bytes, tipo, esperado] of /** @type {[string, Buffer, string, string][]} */ ([
    ['UTF-8', Buffer.from('Diseño €'), 'text/html', 'Diseño €'],
    ['UTF-8 aunque el servidor diga otra cosa', Buffer.from('Diseño'), 'text/html; charset=iso-8859-1', 'Diseño'],
    ['el juego que dice el servidor', Buffer.from('Diseño', 'latin1'), 'text/html; charset="ISO-8859-1"', 'Diseño'],
    ['el juego que dice la página', Buffer.from(`${META}Diseño`, 'latin1'), '', `${META}Diseño`],
    ['un juego que no existe', Buffer.from('Diseño', 'latin1'), 'text/html; charset=cualquiera', 'Diseño'],
    ['sin ningún dato', Buffer.from('Diseño', 'latin1'), '', 'Diseño'],
    ['vacía', Buffer.from(''), '', ''],
  ]))
    ver(`letras de una página: ${que}`, textoDePagina(bytes, tipo) === esperado, textoDePagina(bytes, tipo));
  // La regla de fechas y contacto. Los casos enteros están en probar_parser.js
  for (const [encabezado, enTrabajo, enProyecto, enEstudio] of [
    ['**Acme** | Dev | *2024*', '*2024*', '*2024*', '*2024*'],
    ['**Acme** | Pasante 2023', '', 'Pasante 2023', ''],
    ['**Acme** | Dev | Marzo 2025 - Actualidad', 'Marzo 2025 - Actualidad', 'Marzo 2025 - Actualidad', ''],
    ['**Estudio 2000** | Dev', '', '', ''],
  ]) {
    const partes = encabezado.split(' | ');
    const dio = [fechasDe(partes, true), fechasDe(partes, false), fechasDeEstudio(partes)].map(x => x.join(' | '));
    ver(`fechas de "${encabezado}"`, dio.join('/') === [enTrabajo, enProyecto, enEstudio].join('/'), dio.join('/'));
  }
  ver('un mail y un teléfono son contacto', ['ana@example.com', '+54 11 0000-0000', 'github.com/ana'].every(esContacto));
  ver('un titular no es contacto', !['Dev Jr.', '**ana@example.com**', 'Analista 2015 - 2024'].some(esContacto));
  for (const [idioma, textos] of Object.entries(catalogos()))
    ver(
      `cada estado tiene su texto (${idioma})`,
      ESTADOS_POSTULACION.every(e => textos[`estado.${e}`]),
    );

  console.log(fallas ? `${fallas} falla(s)` : 'Todo OK');
  process.exit(fallas ? 1 : 0);
})();
