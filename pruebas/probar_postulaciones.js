// Prueba "Mis postulaciones": scripts\postulaciones.js en una carpeta temporal, el CSV de la página y los nodos que lo llaman.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { listar, cambiar } = require('../scripts/postulaciones.js');
const { correrNodo, RAIZ } = require('./correr_nodo.js');

let fallas = 0;
const ver = (nombre, ok) => {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}`);
  if (!ok) fallas++;
};
const error = async f => {
  try {
    await f();
    return '';
  } catch (e) {
    return e.message;
  }
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'postulaciones-'));
const crear = (carpeta, p) => {
  fs.mkdirSync(path.join(dir, carpeta));
  if (p !== undefined) fs.writeFileSync(path.join(dir, carpeta, 'postulacion.json'), typeof p === 'string' ? p : JSON.stringify(p));
};
const base = {
  empresa: 'Acmé S.A.',
  puesto: 'Backend Jr.',
  url: 'https://acme.com/1',
  ats: 'Lever',
  cv: 'CV.pdf',
  estado: 'generada',
  enviada: '',
};
const A = '2026-01-10_100000_Acme_Backend';
const B = '2026-01-12_100000_Otra_Dev';

(async () => {
  try {
    ver('sin la carpeta salidas: lista vacía', listar(path.join(dir, 'no_existe')).postulaciones.length === 0);
    crear(A, base);
    crear(B, { ...base, empresa: 'Otra', url: 'javascript:alert(1)' });
    crear('2025-12-01_100000_CV_convertido');
    crear('2026-01-13_100000_Rota', '{ esto no es json');
    fs.writeFileSync(path.join(dir, A, 'CV.pdf'), 'x');
    let r = listar(dir, '2026-01-15');
    ver('lista solo las que tienen postulacion.json, la última primero', r.postulaciones.map(p => p.carpeta).join() === `${B},${A}`);
    ver('avisa de la que está rota sin cortar', r.avisos.length === 1 && /Rota/.test(r.avisos[0]));
    ver('una URL que no es http no pasa', r.postulaciones[0].url === '' && r.postulaciones[1].url === base.url);
    ver('solo enlaza el CV si el archivo está', r.postulaciones[0].cv === '' && r.postulaciones[1].cv === 'CV.pdf');
    const de = x => x.postulaciones.find(p => p.carpeta === A);
    r = cambiar(dir, A, 'enviada', '2026-01-15');
    ver('enviada: anota la fecha', de(r).estado === 'enviada' && de(r).enviada === '2026-01-15' && de(r).dias === 0 && !de(r).sinRespuesta);
    ver('día 6: todavía no avisa', !de(listar(dir, '2026-01-21')).sinRespuesta);
    ver('día 7: sin respuesta', de(listar(dir, '2026-01-22')).sinRespuesta && de(listar(dir, '2026-01-22')).dias === 7);
    r = cambiar(dir, A, 'entrevista', '2026-02-01');
    ver('entrevista: conserva la fecha de envío y no avisa', de(r).enviada === '2026-01-15' && !de(r).sinRespuesta);
    r = cambiar(dir, A, 'generada', '2026-02-01');
    ver('volver a sin mandar: borra la fecha', de(r).enviada === '' && de(r).dias === null);
    ver('no toca los otros datos', de(r).empresa === 'Acmé S.A.' && !fs.existsSync(path.join(dir, A, 'postulacion.json.tmp')));
    for (const [c, e] of [
      ['../otra', 'enviada'],
      [A, 'ganada'],
      ['2026-01-10_100000_No_existe', 'enviada'],
    ])
      ver(`rechaza ${c} ${e}`, !!(await error(() => cambiar(dir, c, e))));

    // Por línea de comandos, como lo llama n8n
    const cli = (...a) =>
      JSON.parse(execFileSync('node', [path.join(RAIZ, 'scripts', 'postulaciones.js'), dir, ...a], { encoding: 'utf8' }));
    ver('línea de comandos: lista con acentos', cli('listar').postulaciones[1].empresa === 'Acmé S.A.');
    ver('línea de comandos: cambia', cli('cambiar', A, 'rechazo').postulaciones[1].estado === 'rechazo');
    ver('línea de comandos: el error vuelve en el JSON', cli('cambiar', '..', 'enviada').ok === false);

    // Nodos
    const nodo = json => correrNodo('Validar postulación', { json });
    ver('nodo: sin datos lista', / listar --idioma es$/.test((await nodo({ body: {} })).json.comando));
    ver(
      'nodo: con datos cambia',
      (await nodo({ body: { carpeta: A, estado: 'enviada' } })).json.comando.endsWith(` cambiar ${A} enviada --idioma es`),
    );
    ver('nodo: sin la clave local no se puede', /no salió de la página/.test(await error(() => nodo({ body: {}, query: { t: 'x' } }))));
    for (const body of [
      { carpeta: `${A} & calc`, estado: 'enviada' },
      { carpeta: A, estado: 'enviada & calc' },
      { carpeta: '..', estado: 'enviada' },
      { carpeta: A },
    ])
      ver(`nodo: rechaza ${JSON.stringify(body)}`, /no válid[oa]/.test(await error(() => nodo({ body }))));
    ver(
      'nodo: un error del script llega a la página',
      /borrado su carpeta/.test(
        await error(() =>
          correrNodo('Lista de postulaciones', {
            json: { stdout: '{"ok":false,"message":"puede que hayas borrado su carpeta"}' },
            nodos: { 'Validar postulación': {} },
          }),
        ),
      ),
    );

    // CSV de la página
    const web = fs.readFileSync(path.join(RAIZ, 'web', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
    const csv = new Function(
      'T',
      `${web.match(/^const ESTADOS = .*$/m)[0]}\n${web.match(/^const fechaCorta = .*$/m)[0]}\n${web.match(/^function postulacionesACsv[\s\S]*?^}$/m)[0]}\nreturn postulacionesACsv;`,
    )(require('../scripts/textos_node.js').textosDe('es'));
    const filas = csv([{ ...base, puesto: '=HYPERLINK("x")', fecha: '2026-01-10', enviada: '2026-01-15', estado: 'enviada' }]).split(
      '\r\n',
    );
    ver(
      'CSV: columnas, fechas y comillas',
      filas[0].startsWith('\ufeff"Puesto";"Empresa"') && filas[1].includes('"Enviada";"10/01/2026";"15/01/2026";"Lever"'),
    );
    ver('CSV: un texto que parece fórmula no se ejecuta', filas[1].startsWith('"\'=HYPERLINK(""x"")"'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(fallas ? `\n${fallas} fallas` : '\nTodo OK');
  process.exit(fallas ? 1 : 0);
})();
