// Execute Command descarta los ítems: el CV validado se vuelve a armar como archivo para guardarlo.
const v = $('Validar CV nuevo').first().json;
const binary = { data: await this.helpers.prepareBinaryData(Buffer.from(v.md, 'utf8'), 'cv_maestro.md', 'text/markdown') };
const salida = String($input.first().json.stdout || '');
if (!/respaldado|nuevo/.test(salida)) throw new Error(`No pude respaldar el CV anterior, así que no lo reemplacé: ${String($input.first().json.stderr || salida).slice(0, 200)}`);
return [{ json: { ruta: v.ruta, respaldo: /respaldado/.test(salida) ? v.respaldo : '' }, binary }];
