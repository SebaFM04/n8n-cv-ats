// Valida la respuesta de Claude (adaptar, traducir u ordenar): fija nombre y contacto, corre el control anti-invento
// (scripts/validador.js) y arma el informe y la respuesta para la página.
const resp = $input.first().json;
const modo = $('Obtener entradas').first().json.modo;
const fuenteNodo = $('Preparar CV fuente').first().json;
// El texto sacado de un PDF o Word viene cortado en renglones ("equipo" / "ágil"): para comparar se une
const f = modo === 'ordenar' ? { ...fuenteNodo, fuenteTexto: fuenteNodo.fuenteTexto.replace(/[ \t]*\r?\n[ \t]*/g, ' ') } : fuenteNodo;
const traducir = modo === 'traducir';
const ordenar = modo === 'ordenar';
// Al adaptar, el contexto sale de "Detectar ATS"; al traducir u ordenar, lo arma "Armar pedido a Claude"
const o = traducir || ordenar ? $('Armar pedido a Claude').first().json.contexto : $('Detectar ATS y extraer oferta').first().json;

/*COMANDOS*/
/*COBERTURA*/
/*IDIOMA*/
/*VALIDADOR*/
const lang = idiomaValido(o.idioma.cv);
const L = IDIOMAS[lang];

const texto = (resp.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
if (!texto) throw new Error('La API de Claude no devolvió texto: ' + JSON.stringify(resp).slice(0, 500));
let r;
try { r = JSON.parse(texto.slice(texto.indexOf('{'), texto.lastIndexOf('}') + 1)); }
catch (err) { throw new Error('La respuesta de Claude no es JSON válido. Probá de nuevo. Inicio: ' + texto.slice(0, 300)); }

const cv = r.cv;
const inf = r.informe || {};
if (!cv || !Array.isArray(cv.sections)) throw new Error('La respuesta no tiene cv.sections.');

// Nombre y contacto SIEMPRE salen del CV fuente (la IA no los puede tocar).
// Al ordenar un CV importado no hay fuente con formato: los trae Claude y pasan por el mismo control que el resto.
if (!ordenar) {
  cv.name = f.cvBase.name;
  cv.contact = f.cvBase.contact;
}
cv.lang = lang;

// Sin guiones largos
// Nombres que en tu CV empiezan con punto (.NET): si Claude se come el punto ("NET"), se repone
const conPunto = [...new Set(f.fuenteTexto.match(/(?<![A-Za-z0-9])\.[A-Z][A-Za-z0-9]+/g) || [])]
  .filter(n => !new RegExp(`(^|[^A-Za-z0-9.])${n.slice(1)}(?![A-Za-z0-9])`).test(f.fuenteTexto));
const reponerPunto = s => conPunto.reduce((t, n) => t.replace(new RegExp(`(^|[\\s,(/])${n.slice(1)}(?![A-Za-z0-9])`, 'g'), `$1${n}`), s);
const limpiar = s => reponerPunto(String(s).replace(/\s*—\s*/g, ', ').replace(/\s*–\s*/g, ' - '));
cv.headline = limpiar(cv.headline || '');
if (ordenar) {
  cv.name = limpiar(cv.name || '').trim();
  cv.contact = (Array.isArray(cv.contact) ? cv.contact : []).map(limpiar).filter(x => x.trim());
  if (!cv.name) throw new Error('Claude no encontró el nombre en el CV. Revisá el archivo o completalo a mano en el editor.');
}
// Una lista de habilidades no repite: al reponer el punto, "NET, .NET" quedaba ".NET, .NET"
const sinRepetir = s => { const vistos = new Set(); return s.split(', ').filter(x => { const k = x.trim().toLowerCase(); return !vistos.has(k) && vistos.add(k); }).join(', '); };
cv.sections = cv.sections.map(([t, items]) => [limpiar(t), (items || []).map(it => it.map(limpiar)).map(it => (it[0] === 'kv' ? [it[0], it[1], sinRepetir(it[2] || '')] : it))]);

const lista = a => (a && a.length ? a.map(x => `- ${x}`).join('\n') : '- (ninguno)');
const motorTexto = $('Obtener entradas').first().json.motor === 'claude_code' ? 'Claude Code (tu suscripción)' : 'API de Anthropic';


if (ordenar) {
  // El texto importado no tiene entradas para comparar: se controla término por término, y que las empresas existan
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const textos = [cv.name, ...cv.contact, cv.headline, ...cv.sections.flatMap(([, items]) => items.flatMap(it => it.slice(1)))];
  const sospechosos = terminosAjenos({ textos, fuente: f.fuenteTexto, mirarMayusculas: lang === 'es', terminosEn }).map(x => x.palabra);
  for (const [, items] of cv.sections) for (const it of items)
    if (it[0] === 'job' && !norm(f.fuenteTexto).includes(norm(it[2] || it[1]))) sospechosos.push(`Empresa no reconocida: ${it[2]}`);
  // Que no se pierda nada: palabras del texto importado que no quedaron en el CV ordenado
  const resultado = norm(aTexto(cv));
  const vistas = new Set();
  const perdidas = [];
  for (const m of f.fuenteTexto.matchAll(/[\p{L}\p{N}#+]{3,}/gu)) {
    const w = norm(m[0]);
    if (vistas.has(w)) continue;
    vistas.add(w);
    if (!new RegExp(`(^|[^a-z0-9])${escRe(w)}($|[^a-z0-9])`).test(resultado)) perdidas.push(m[0]);
  }
  const base = `${slugArchivo(nombrePropio(cv.name))}_${o.base}`;
  const c = comandos(o.sistema, o.proyecto, o.carpeta, base);
  const md = aMarkdown(cv);
  const informe = `# Informe: CV importado y ordenado con Claude

**CV fuente:** ${f.origenCv}
**Generado con:** ${motorTexto}
**Fecha:** ${o.carpeta.split('/salidas/')[1].slice(0, 10)}

Todavía no se guardó como tu CV maestro: revisalo en "Editar mi CV" y tocá Guardar.

## REVISAR A MANO: términos que no están en el archivo
${sospechosos.length ? lista(sospechosos) : '- Ninguno.'}

## REVISAR A MANO: palabras del archivo que no quedaron en el CV
${perdidas.length ? lista(perdidas.slice(0, 60)) : '- Ninguna. Está todo el texto.'}

## Decisiones para revisar
${lista(inf.cambios)}

## Consejos
${lista(inf.consejos)}
`;
  const respuesta = {
    ok: true, modo: 'ordenar', md, idioma: { cv: lang, nombre: L.nombre }, sospechosos, perdidas: perdidas.slice(0, 60),
    cambios: inf.cambios || [], consejos: inf.consejos || [], informe,
    carpeta: o.carpeta.split('/salidas/')[1], carpetaVisible: c.carpetaVisible,
    archivos: nombresArchivos(base),
  };
  return [{ json: {
    respuesta, carpeta: o.carpeta, base, comandoMkdir: c.comandoMkdir, comando: c.comando, sospechosos,
    mensaje: `CV ordenado. Archivos en ${c.carpetaVisible}.`,
    archivos: [
      { nombre: 'cv.json', contenido: JSON.stringify(cv, null, 1), mime: 'application/json' },
      { nombre: 'informe.md', contenido: informe, mime: 'text/markdown' },
      ...archivosTexto(cv, base),
    ],
  } }];
}

// Control entrada por entrada contra el CV fuente. v.cv ya viene con las fechas y empresas repuestas y sin entradas inventadas.
const v = validarCv({ cv, cvBase: f.cvBase, fuenteTexto: f.fuenteTexto, noTengo: f.noTengo, lang, langFuente: detectarIdioma(f.fuenteTexto).idioma || 'es',
  modo, oferta: traducir ? '' : `${o.oferta.titulo} ${o.oferta.empresa}`, terminosEn, textoDeCv });
const sospechosos = v.sospechosos;
const control = { alertas: v.alertas, corregidos: v.corregidos, sacados: v.sacados, omitidos: v.omitidos, cambios: v.cambios, mismoIdioma: v.mismoIdioma, rojas: v.rojas, amarillas: v.amarillas };
const alertasDe = nivel => v.alertas.filter(a => a.nivel === nivel).map(a => `${a.donde}: ${a.motivos.map(m => m.texto).join('. ')}`)
  .concat(v.omitidos.filter(x => x.nivel === nivel).map(x => `${x.tipo} de tu CV que no quedó: ${x.texto}`));
const informeControl = `## REVISAR ANTES DE MANDAR
${v.rojas ? lista(alertasDe('rojo')) : '- Nada en rojo.'}

## Conviene mirar
${v.amarillas ? lista(alertasDe('amarillo')) : '- Nada.'}

## Lo que corregí solo
${lista([...v.corregidos.map(c => `${c.entrada}: en ${c.campo.toLowerCase()}, Claude puso "${c.habia}" y volvió a "${c.quedo}"`),
    ...v.sacados.map(x => `${x.tipo} que no está en tu CV, sacado: ${x.texto.split('\n').join(' / ')}`)])}

Este control compara datos, no el sentido: una frase exagerada con palabras de tu CV no la detecta. Leelo antes de mandarlo.`;

if (traducir) {
  const base = `${slugArchivo(nombrePropio(cv.name))}_${o.base}${L.sufijo}`;
  const c = comandos(o.sistema, o.proyecto, o.carpeta, base);
  const hoy = o.carpeta.split('/salidas/')[1].slice(0, 10);
  const informe = `# Informe de traducción de CV

**Idioma:** ${L.nombre}
**CV fuente:** ${f.origenCv}
**Generado con:** ${motorTexto}
**Fecha:** ${hoy}

${informeControl}

## Decisiones de traducción
${lista(inf.cambios)}

## Consejos
${lista(inf.consejos)}
`;
  const respuesta = {
    ok: true, modo: 'traducir', idioma: { cv: lang, nombre: L.nombre }, sospechosos, control, md: aMarkdown(v.cv), base,
    cambios: inf.cambios || [], consejos: inf.consejos || [], informe,
    carpeta: o.carpeta.split('/salidas/')[1], carpetaVisible: c.carpetaVisible,
    archivos: nombresArchivos(base),
  };
  return [{ json: {
    respuesta, carpeta: o.carpeta, base, comandoMkdir: c.comandoMkdir, comando: c.comando, sospechosos,
    mensaje: `CV traducido al ${L.nombre.toLowerCase()}. Archivos en ${c.carpetaVisible}.`,
    archivos: [
      { nombre: 'cv.json', contenido: JSON.stringify(v.cv, null, 1), mime: 'application/json' },
      { nombre: 'informe.md', contenido: informe, mime: 'text/markdown' },
      ...archivosTexto(v.cv, base),
    ],
  } }];
}

// Cobertura: de las palabras del aviso que tiene tu CV fuente, cuántas quedaron en el CV adaptado
const cob = cobertura({ aviso: o.cobertura.terminos.map(t => t.enAviso).join('\n'), fuente: f.fuenteTexto, adaptado: textoDeCv(v.cv) });
const perfil = o.perfil;

const empresa = o.oferta.empresa || inf.empresa || 'Empresa';
const base = `${slugArchivo(nombrePropio(cv.name))}_${o.base}${L.sufijo}`;
const c = comandos(o.sistema, o.proyecto, o.carpeta, base);
const hoy = o.carpeta.split('/salidas/')[1].slice(0, 10);

const informe = `# Informe de adaptación de CV

**Oferta:** ${o.oferta.titulo}
**Empresa:** ${empresa}
**Origen de la oferta:** ${o.origen}${o.url ? ` (${o.url})` : ''}
**CV fuente:** ${f.origenCv}
**Idioma del CV:** ${L.nombre}${o.idioma.elegido === 'auto' ? ' (el del aviso)' : ' (lo elegiste vos)'}
**Generado con:** ${motorTexto}
**Fecha:** ${hoy}

## ATS detectado: ${o.ats}${o.ats_tipo === 'portal' ? ' (portal de empleo)' : ''}
- Confianza: ${o.ats_confianza}
${o.portal && o.portal !== o.ats ? `- Oferta publicada en: ${o.portal}\n` : ''}${o.enlace_postulacion ? `- Enlace de postulación: ${o.enlace_postulacion}\n` : ''}- En qué me basé:
${o.ats_evidencia.length ? o.ats_evidencia.map(x => `  - ${x}`).join('\n') : '  - nada concluyente'}
${o.otros_ats.length ? `- Otras señales más débiles: ${o.otros_ats.join(', ')}\n` : ''}- Consejo: ${o.ats_tips}
- Perfil usado: ${perfil.nombre}. ${perfil.resumen}
- Archivo a subir: ${perfil.aviso_formato}

## Cobertura de palabras del aviso
${cob.total ? `- El aviso nombra ${cob.total} palabra(s) clave de mi diccionario. Tu CV fuente tiene ${cob.tenes}.
- En el CV adaptado quedaron ${cob.quedaron} de esas ${cob.tenes}${cob.porcentaje === null ? '' : ` (${cob.porcentaje} %)`}.
${cob.perdidos.length ? `- Las tenés pero no quedaron en el CV adaptado: ${cob.perdidos.join(', ')}. Si importan, volvé a generar o agregalas a mano.\n` : ''}${cob.faltan.length ? `- No están en tu CV fuente (no se agregaron): ${cob.faltan.join(', ')}.\n` : ''}` : '- El aviso no nombra palabras de mi diccionario: revisá a mano las del informe de Claude.\n'}
## Avisos de la extracción
${lista(o.avisos)}

${informeControl}

## Palabras clave del aviso que SÍ cubrís
${lista(inf.palabras_clave_cubiertas)}

## Requisitos del aviso que NO tenés (no se agregaron)
${lista(inf.palabras_clave_faltantes)}

## Cambios hechos
${lista(inf.cambios)}

## Consejos
${lista(inf.consejos)}
`;

const mensaje = `ATS detectado: ${o.ats} (confianza ${o.ats_confianza}), perfil ${perfil.nombre}. ${cob.tenes ? `Cobertura: ${cob.quedaron} de ${cob.tenes} palabras del aviso que tenés. ` : ''}Archivos en ${c.carpetaVisible} (PDF, DOCX, cv.json e informe.md). `
  + (v.rojas ? `OJO: hay ${v.rojas} punto(s) para revisar a mano en informe.md.` : 'El control no encontró nada en rojo.');

const respuesta = {
  ok: true, modo: 'adaptar', ats: o.atsInfo, oferta: { titulo: o.oferta.titulo, empresa, ubicacion: o.oferta.ubicacion },
  avisos: o.avisos, sospechosos, control, cobertura: cob, perfil, idioma: { ...o.idioma, nombre: L.nombre }, cubiertas: inf.palabras_clave_cubiertas || [], faltantes: inf.palabras_clave_faltantes || [],
  cambios: inf.cambios || [], consejos: inf.consejos || [], informe, md: aMarkdown(v.cv), base,
  carpeta: o.carpeta.split('/salidas/')[1], carpetaVisible: c.carpetaVisible,
  archivos: nombresArchivos(base),
};
return [{ json: {
  respuesta,
  carpeta: o.carpeta, base, comandoMkdir: c.comandoMkdir, comando: c.comando, mensaje, ats: o.ats, sospechosos,
  archivos: [
    { nombre: 'cv.json', contenido: JSON.stringify(v.cv, null, 1), mime: 'application/json' },
    { nombre: 'informe.md', contenido: informe, mime: 'text/markdown' },
    // Para "Mis postulaciones" (scripts/postulaciones.js)
    { nombre: 'postulacion.json', contenido: JSON.stringify({ empresa: o.oferta.empresa || inf.empresa || '', puesto: o.oferta.titulo || inf.puesto || '', url: o.url || '',
      ats: o.ats_tipo === 'ninguno' ? '' : o.ats || '', cv: `${base}.pdf`, estado: 'generada', enviada: '' }, null, 2) + '\n', mime: 'application/json' },
    // El aviso como lo leyó el flujo: las ofertas se dan de baja y sirve para preparar la entrevista
    { nombre: 'aviso.txt', contenido: [o.oferta.titulo, empresa, o.oferta.ubicacion, o.url, '', o.oferta.descripcion].filter((x, k) => x || k === 4).join('\n'), mime: 'text/plain' },
    ...archivosTexto(v.cv, base),
  ],
} }];
