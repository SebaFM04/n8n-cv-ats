// Arma el pedido a Claude con tu CV fuente (Markdown): adaptar a una oferta o, en modo "traducir", traducir el CV entero.
const f = $('Preparar CV fuente').first().json;
const e = $('Obtener entradas').first().json;
/*IDIOMA*/
const traducir = e.modo === 'traducir';

// Contexto que usan este nodo y "Validar respuesta": al adaptar sale de "Detectar ATS"; al traducir se arma acá
let o;
if (traducir) {
  const ahora = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
  const sello = ahora.slice(0, 10) + '_' + ahora.slice(11, 19).replace(/:/g, '');
  o = { proyecto: e.proyecto, modelo: e.modelo, sistema: e.sistema, notas: e.notas, url: '', origen: 'traducción del CV',
    carpeta: `${e.proyecto}/salidas/${sello}_Traduccion_EN`, base: 'CV', idioma: { cv: 'en', elegido: 'en', aviso: '', fuente: '' } };
} else {
  o = $('Detectar ATS y extraer oferta').first().json;
}
const L = IDIOMAS[idiomaValido(o.idioma.cv)];
const T = L.titulos;

// Forma de la respuesta (la misma para adaptar y traducir, así sirve el mismo esquema en Claude Code)
const formato = `FORMATO DE RESPUESTA: devolvé SOLO un objeto JSON válido, sin texto antes ni después, sin bloque de código, con esta forma exacta:
{
  "cv": {
    "headline": "string",
    "sections": [
      ["${T[0]}", [["p", "párrafo"]]],
      ["${T[1]}", [["kv", "Categoría", "item, item, item"]]],
      ["${T[2]}", [["job", "Puesto", "Empresa", "MM/AAAA - MM/AAAA"], ["b", "viñeta"]]],
      ["${T[3]}", [["proj", "Nombre | Tecnologías", "Contexto"], ["b", "viñeta"]]],
      ["${T[4]}", [["edu", "Título", "Institución", "Fechas"]]],
      ["${T[5]}", [["b", "texto"]]],
      ["${T[6]}", [["kv", "Idioma", "nivel"]]]
    ],
    "keywords": "palabras clave separadas por coma para los metadatos del PDF"
  },
  "informe": {
    "puesto": "nombre corto del puesto",
    "empresa": "nombre de la empresa",
    "palabras_clave_cubiertas": ["..."],
    "palabras_clave_faltantes": ["requisitos del aviso que el candidato no tiene"],
    "cambios": ["qué cambiaste y por qué, en frases cortas"],
    "consejos": ["consejos concretos para esta postulación y este ATS"]
  }
}
Tipos de ítem permitidos: "p" (párrafo), "kv" (categoría: valores), "job", "proj", "edu", "b" (viñeta).
El "informe" va SIEMPRE en español rioplatense, aunque el CV esté en otro idioma: es para el candidato.`;

const systemAdaptar = `Sos un especialista en CVs y sistemas ATS que trabaja para un candidato de Argentina.
Tu tarea: adaptar el CV del candidato a una oferta laboral para que pase el filtro ATS y lo encuentre el reclutador.

REGLAS INNEGOCIABLES (si rompés una, el CV no sirve):
1. Solo podés usar hechos que estén en el CV FUENTE. Podés elegir, ordenar, resumir y reescribir, pero NUNCA agregar tecnologías, proyectos, empresas, logros, fechas, métricas, certificaciones ni años de experiencia que no estén ahí.
2. Respetá la lista LO QUE NO TENGO: esas cosas no van como experiencia ni como habilidad.
3. Si la oferta pide algo que el candidato no tiene, NO lo pongas. Anotalo en "palabras_clave_faltantes".
4. ${L.fechas}
5. IDIOMA DEL CV: ${L.nombre.toUpperCase()}. ${L.regla} No uses guiones largos (—) en ningún texto.
6. Títulos de sección estándar en mayúsculas (${T.join(', ')}).
7. Usá las mismas palabras que el aviso cuando el candidato realmente tiene eso (por ejemplo, si el aviso dice "APIs" y el CV dice "API", usá "APIs").
8. El titular (headline) puede usar el nombre del puesto buscado agregando "Jr." o "Trainee" si corresponde, más el stack real del candidato.
9. Ordená secciones y viñetas según lo que más le importa a la oferta. Podés omitir proyectos o cursos irrelevantes. Máximo 2 páginas.
10. Una entrada de experiencia es ["job", "Puesto", "Empresa", "Fechas"]. No cambies empresas ni el sentido de los puestos (solo se traducen si el CV va en otro idioma).

${formato}`;

const systemTraducir = `Sos un traductor especializado en CVs técnicos y sistemas ATS, que trabaja para un candidato de Argentina.
Tu tarea: traducir al ${L.nombre.toLowerCase()} el CV FUENTE completo, para postular a trabajos en ese idioma.

REGLAS INNEGOCIABLES (si rompés una, el CV no sirve):
1. Es una traducción fiel: los mismos hechos, las mismas secciones y las mismas entradas, en el mismo orden. NUNCA agregues ni saques tecnologías, proyectos, empresas, logros, fechas, métricas, certificaciones ni años de experiencia.
2. ${L.regla}
3. ${L.fechas}
4. Títulos de sección estándar en mayúsculas (${T.join(', ')}). Una sección que no corresponda a ninguno lleva un título equivalente, también en mayúsculas.
5. Podés pulir la redacción para que suene natural (por ejemplo, viñetas que empiecen con un verbo de acción), sin cambiar lo que dice.
6. No uses guiones largos (—) en ningún texto.
7. En el informe: "puesto" y "empresa" vacíos, "palabras_clave_cubiertas" y "palabras_clave_faltantes" vacías, "cambios" con las decisiones de traducción que conviene revisar (títulos de estudio, puestos, términos dudosos) y "consejos" con lo que convenga revisar antes de usarlo.

${formato}`;

const system = traducir ? systemTraducir : systemAdaptar;

let user;
if (traducir) {
  user = `NOTAS DEL CANDIDATO: ${o.notas || 'ninguna'}

CV FUENTE EN MARKDOWN (única fuente de verdad):
${f.fuenteTexto}`;
} else {
// Perfil del ATS (scripts/ats_detector.js) y palabras clave del aviso que el CV fuente tiene o no (scripts/cobertura.js)
const perfil = o.perfil;
const cob = o.cobertura;
const conForma = t => (t.enFuente && t.enFuente.toLowerCase() !== t.enAviso.toLowerCase() ? `${t.enAviso} (en el CV fuente: "${t.enFuente}")` : t.enAviso);
const tiene = cob.terminos.filter(t => t.enFuente).map(conForma);
const noTiene = cob.terminos.filter(t => !t.enFuente).map(t => t.enAviso);

user = `IDIOMA DEL CV: ${L.nombre} (el aviso está en ${o.idioma.aviso === 'en' ? 'inglés' : o.idioma.aviso === 'es' ? 'español' : 'un idioma que no pude detectar'}).
ATS DETECTADO: ${o.ats}${o.ats_tipo === 'portal' ? ' (portal de empleo)' : ''} (confianza ${o.ats_confianza})
Consejos del ATS: ${o.ats_tips}

PERFIL DE ESTE ATS: ${perfil.nombre}. ${perfil.resumen}
Reglas para este perfil (aplicalas siempre por debajo de las REGLAS INNEGOCIABLES):
${perfil.reglas.map(r => '- ' + r).join('\n')}

PALABRAS CLAVE DEL AVISO QUE EL CV FUENTE YA TIENE (usalas con la forma en que las escribe el aviso; que todas queden en el CV):
${tiene.length ? tiene.map(x => '- ' + x).join('\n') : '- (no encontré ninguna de mi diccionario)'}
PALABRAS CLAVE DEL AVISO QUE NO ENCONTRÉ EN EL CV FUENTE (si de verdad no están, no las agregues y anotalas en palabras_clave_faltantes):
${noTiene.length ? noTiene.map(x => '- ' + x).join('\n') : '- (ninguna)'}
Esta lista sale de un diccionario y puede no ser completa: buscá también otras palabras importantes del aviso.
Avisos de la extracción: ${o.avisos.join(' ') || 'ninguno'}

OFERTA
Título: ${o.oferta.titulo}
Empresa: ${o.oferta.empresa}
Ubicación: ${o.oferta.ubicacion}
Tipo: ${o.oferta.tipo}
Descripción:
${o.oferta.descripcion}

NOTAS DEL CANDIDATO PARA ESTA POSTULACIÓN: ${o.notas || 'ninguna'}

LO QUE NO TENGO (no agregar):
${f.noTengo.length ? f.noTengo.map(x => '- ' + x).join('\n') : '- (sin lista)'}

CV FUENTE EN MARKDOWN (única fuente de verdad):
${f.fuenteTexto}`;
}
const body = { model: o.modelo, max_tokens: 8000, system, messages: [{ role: 'user', content: user }] };
const contexto = traducir ? o : null;
if (e.motor !== 'claude_code') return [{ json: { motor: 'api', body, contexto } }];

// Claude Code (suscripción): el pedido viaja en un archivo que scripts/claude_code.js lee y borra
const lista = { type: 'array', items: { type: 'string' } };
const item = { type: 'array', items: { type: 'string' }, minItems: 2 };
const schema = {
  type: 'object', additionalProperties: false, required: ['cv', 'informe'],
  properties: {
    cv: { type: 'object', additionalProperties: false, required: ['headline', 'sections', 'keywords'], properties: {
      headline: { type: 'string' },
      keywords: { type: 'string' },
      sections: { type: 'array', items: { type: 'array', minItems: 2, maxItems: 2,
        items: { anyOf: [{ type: 'string' }, { type: 'array', items: item }] } } },
    } },
    informe: { type: 'object', additionalProperties: false,
      required: ['puesto', 'empresa', 'palabras_clave_cubiertas', 'palabras_clave_faltantes', 'cambios', 'consejos'],
      properties: { puesto: { type: 'string' }, empresa: { type: 'string' }, palabras_clave_cubiertas: lista,
        palabras_clave_faltantes: lista, cambios: lista, consejos: lista } },
  },
};
const ruta = `${o.proyecto}/salidas/.pedido_${Date.now()}.json`;
const win = x => x.replace(/\//g, '\\');
const comando = o.sistema === 'windows'
  ? `node "${win(o.proyecto)}\\scripts\\claude_code.js" "${win(ruta)}"`
  : `node "${o.proyecto}/scripts/claude_code.js" "${ruta}"`;
const pedido = JSON.stringify({ system, user, schema, model: o.modelo });
return [{
  json: { motor: 'claude_code', ruta, comando, contexto },
  binary: { data: await this.helpers.prepareBinaryData(Buffer.from(pedido, 'utf8'), 'pedido.json', 'application/json') },
}];
