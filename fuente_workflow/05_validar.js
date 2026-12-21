// Valida la respuesta de Claude (adaptar, traducir u ordenar), fija nombre y contacto, y marca términos que no están en tu CV fuente.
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
cv.sections = cv.sections.map(([t, items]) => [limpiar(t), (items || []).map(it => it.map(limpiar))]);

// Control anti-invento: términos técnicos que no aparecen en el CV fuente
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const fuente = norm(f.fuenteTexto + ' ' + JSON.stringify(f.cvBase));
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Palabra completa (no substring): "Go" no matchea dentro de "código"; acepta plural simple (APIs -> API)
const enFuente = w => {
  const n = norm(w);
  const prueba = t => new RegExp(`(^|[^a-z0-9])${escRe(t)}($|[^a-z0-9])`).test(fuente);
  return prueba(n) || (n.length > 3 && /s$/.test(n) && prueba(n.slice(0, -1)));
};
const TECH = new Set(['react', 'java', 'python', 'docker', 'kubernetes', 'azure', 'aws', 'gcp', 'node', 'vue', 'spring', 'django',
  'laravel', 'php', 'ruby', 'go', 'golang', 'kotlin', 'swift', 'flutter', 'terraform', 'linux', 'mongodb', 'postgresql', 'oracle',
  'redis', 'kafka', 'graphql', 'blazor', 'razor', 'mvc', 'entity', 'linq', 'dapper', 'bootstrap', 'tailwind', 'sass', 'figma',
  'postman', 'swagger', 'cypress', 'playwright', 'appium', 'sap', 'abap', 'salesforce', 'excel', 'nestjs', 'express', 'nextjs',
  'redux', 'rabbitmq', 'microservicios', 'microservices', 'mcp', 'langchain', 'llm', 'llms', 'rag', 'scrum', 'kanban', 'jenkins', 'git']);
// Términos del diccionario (scripts/cobertura.js) que tiene el CV fuente: cuentan como propios en cualquier idioma
// ("microservices" en un CV en inglés cuando el fuente dice "microservicios")
const terminosFuente = new Set(terminosEn(f.fuenteTexto).map(t => t.nombre));
const deLaFuente = w => terminosEn(w).some(t => terminosFuente.has(t.nombre));
const textos = ordenar ? [cv.name, ...cv.contact, cv.headline] : [cv.headline];
for (const [, items] of cv.sections) for (const it of items) textos.push(...it.slice(1));
const setSosp = new Set();
for (const t of textos) {
  const s = String(t);
  for (const m of s.matchAll(/[A-Za-zÁÉÍÓÚáéíóúÑñ0-9#+./-]+/g)) {
    const w = m[0].replace(/^[./-]+|[.,/-]+$/g, '');
    if (w.length < 2) continue;
    const antes = s.slice(0, m.index).trimEnd();
    const inicioFrase = antes === '' || /[.:;!?|]$/.test(antes);
    // En otro idioma no se mira la mayúscula a mitad de frase: puestos y títulos traducidos la llevan
    const mayuscula = lang === 'es' && /^[A-ZÁÉÍÓÚ]/.test(w) && !inicioFrase;
    const tecnico = /.[A-Z]/.test(w) || /\d/.test(w) || /[#+.\/]/.test(w) || mayuscula || TECH.has(norm(w));
    if (tecnico && !enFuente(w) && !deLaFuente(w)) setSosp.add(w);
  }
}
const ignorar = new Set(['jr', 'jr.', 'junior', 'trainee']);
const sospechosos = [...setSosp].filter(w => !ignorar.has(norm(w)) && !/^\d{2}\/\d{4}$/.test(w));
// Tecnologías y habilidades del diccionario que aparecen en el CV nuevo y no en el fuente (sirve en los dos idiomas)
for (const t of terminosEn(textoDeCv(cv))) {
  if (!terminosFuente.has(t.nombre) && !sospechosos.some(x => norm(x) === norm(t.forma))) sospechosos.push(t.forma);
}

// Empresas de experiencia: tienen que existir en el CV fuente
const empresas = [];
for (const [, items] of f.cvBase.sections) for (const it of items) if (it[0] === 'job') empresas.push(norm(it[2] || it[1]));
for (const [, items] of cv.sections) for (const it of items) {
  const conocida = ordenar ? fuente.includes(norm(it[2] || it[1])) : empresas.some(e => e && (norm(it[2]).includes(e) || norm(it[1]).includes(e)));
  if (it[0] === 'job' && !conocida) sospechosos.push(`Empresa no reconocida: ${it[2]}`);
}

const lista = a => (a && a.length ? a.map(x => `- ${x}`).join('\n') : '- (ninguno)');
const motorTexto = $('Obtener entradas').first().json.motor === 'claude_code' ? 'Claude Code (tu suscripción)' : 'API de Anthropic';

if (ordenar) {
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

if (traducir) {
  // Que no falte ni sobre ninguna entrada: trabajos, estudios y proyectos tienen que ser los mismos
  const contar = secciones => {
    const n = { job: 0, edu: 0, proj: 0 };
    for (const [, items] of secciones) for (const it of items || []) if (it[0] in n) n[it[0]]++;
    return n;
  };
  const antes = contar(f.cvBase.sections);
  const despues = contar(cv.sections);
  const NOMBRES = { job: 'trabajos', edu: 'estudios', proj: 'proyectos' };
  const faltan = Object.keys(antes).filter(k => antes[k] !== despues[k])
    .map(k => `Tu CV tiene ${antes[k]} ${NOMBRES[k]} y la traducción ${despues[k]}. Revisá que no se haya perdido ni agregado nada.`);
  const base = `${slugArchivo(nombrePropio(cv.name))}_${o.base}${L.sufijo}`;
  const c = comandos(o.sistema, o.proyecto, o.carpeta, base);
  const hoy = o.carpeta.split('/salidas/')[1].slice(0, 10);
  const informe = `# Informe de traducción de CV

**Idioma:** ${L.nombre}
**CV fuente:** ${f.origenCv}
**Generado con:** ${motorTexto}
**Fecha:** ${hoy}

## REVISAR A MANO: entradas
${faltan.length ? lista(faltan) : '- Están todos los trabajos, estudios y proyectos de tu CV.'}

## REVISAR A MANO: términos que no están en tu CV fuente
${sospechosos.length ? lista(sospechosos) + '\n\nSi alguno no corresponde, sacalo del CV o volvé a traducir.' : '- Ninguno. Todo lo técnico sale de tu CV fuente.'}

## Decisiones de traducción
${lista(inf.cambios)}

## Consejos
${lista(inf.consejos)}
`;
  const respuesta = {
    ok: true, modo: 'traducir', idioma: { cv: lang, nombre: L.nombre }, sospechosos, faltanEntradas: faltan,
    cambios: inf.cambios || [], consejos: inf.consejos || [], informe,
    carpeta: o.carpeta.split('/salidas/')[1], carpetaVisible: c.carpetaVisible,
    archivos: nombresArchivos(base),
  };
  return [{ json: {
    respuesta, carpeta: o.carpeta, base, comandoMkdir: c.comandoMkdir, comando: c.comando, sospechosos,
    mensaje: `CV traducido al ${L.nombre.toLowerCase()}. Archivos en ${c.carpetaVisible}.`,
    archivos: [
      { nombre: 'cv.json', contenido: JSON.stringify(cv, null, 1), mime: 'application/json' },
      { nombre: 'informe.md', contenido: informe, mime: 'text/markdown' },
      ...archivosTexto(cv, base),
    ],
  } }];
}

// Cobertura: de las palabras del aviso que tiene tu CV fuente, cuántas quedaron en el CV adaptado
const cob = cobertura({ aviso: o.cobertura.terminos.map(t => t.enAviso).join('\n'), fuente: f.fuenteTexto, adaptado: textoDeCv(cv) });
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

## REVISAR A MANO: términos que no están en tu CV fuente
${sospechosos.length ? lista(sospechosos) + '\n\nSi alguno es falso, sacalo del CV o corregí el CV fuente y volvé a correr el flow.' : '- Ninguno. Todo lo técnico del CV sale de tu CV fuente.'}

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
  + (sospechosos.length ? `OJO: hay ${sospechosos.length} término(s) para revisar a mano en informe.md: ${sospechosos.slice(0, 8).join(', ')}.` : 'No aparecieron términos fuera de tu CV fuente.');

const respuesta = {
  ok: true, modo: 'adaptar', ats: o.atsInfo, oferta: { titulo: o.oferta.titulo, empresa, ubicacion: o.oferta.ubicacion },
  avisos: o.avisos, sospechosos, cobertura: cob, perfil, idioma: { ...o.idioma, nombre: L.nombre }, cubiertas: inf.palabras_clave_cubiertas || [], faltantes: inf.palabras_clave_faltantes || [],
  cambios: inf.cambios || [], consejos: inf.consejos || [], informe,
  carpeta: o.carpeta.split('/salidas/')[1], carpetaVisible: c.carpetaVisible,
  archivos: nombresArchivos(base),
};
return [{ json: {
  respuesta,
  carpeta: o.carpeta, base, comandoMkdir: c.comandoMkdir, comando: c.comando, mensaje, ats: o.ats, sospechosos,
  archivos: [
    { nombre: 'cv.json', contenido: JSON.stringify(cv, null, 1), mime: 'application/json' },
    { nombre: 'informe.md', contenido: informe, mime: 'text/markdown' },
    ...archivosTexto(cv, base),
  ],
} }];
