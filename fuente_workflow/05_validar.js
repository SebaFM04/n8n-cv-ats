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

/*TEXTOS*/
const T = textosDe($('Obtener entradas').first().json.lang);
/*COMANDOS*/
/*COBERTURA*/
/*IDIOMA*/
/*VALIDADOR*/
const lang = idiomaValido(o.idioma.cv);
const L = IDIOMAS[lang];
const nombreIdioma = T(`idioma_cv.${lang}`).replace(/^./, c => c.toUpperCase());

const texto = (resp.content || [])
  .filter(c => c.type === 'text')
  .map(c => c.text)
  .join('');
if (!texto) throw new Error(T('error.claude_sin_texto', { motivo: JSON.stringify(resp).slice(0, 500) }));
let r;
try {
  r = JSON.parse(texto.slice(texto.indexOf('{'), texto.lastIndexOf('}') + 1));
} catch (err) {
  throw new Error(T('error.claude_json', { inicio: texto.slice(0, 300) }));
}

const cv = r.cv;
const inf = r.informe || {};
if (!cv || !Array.isArray(cv.sections)) throw new Error(T('error.claude_forma'));

// Nombre y contacto SIEMPRE salen del CV fuente (la IA no los puede tocar).
// Al ordenar un CV importado no hay fuente con formato: los trae Claude y pasan por el mismo control que el resto.
if (!ordenar) {
  cv.name = f.cvBase.name;
  cv.contact = f.cvBase.contact;
}
cv.lang = lang;

// Sin guiones largos
// Nombres que en tu CV empiezan con punto (.NET): si Claude se come el punto ("NET"), se repone
const conPunto = [...new Set(f.fuenteTexto.match(/(?<![A-Za-z0-9])\.[A-Z][A-Za-z0-9]+/g) || [])].filter(
  n => !new RegExp(`(^|[^A-Za-z0-9.])${n.slice(1)}(?![A-Za-z0-9])`).test(f.fuenteTexto),
);
const reponerPunto = s => conPunto.reduce((t, n) => t.replace(new RegExp(`(^|[\\s,(/])${n.slice(1)}(?![A-Za-z0-9])`, 'g'), `$1${n}`), s);
const limpiar = s =>
  reponerPunto(
    String(s)
      .replace(/\s*—\s*/g, ', ')
      .replace(/\s*–\s*/g, ' - '),
  );
cv.headline = limpiar(cv.headline || '');
if (ordenar) {
  cv.name = limpiar(cv.name || '').trim();
  cv.contact = (Array.isArray(cv.contact) ? cv.contact : []).map(limpiar).filter(x => x.trim());
  if (!cv.name) throw new Error(T('error.claude_nombre'));
}
// Una lista de habilidades no repite: al reponer el punto, "NET, .NET" quedaba ".NET, .NET"
const sinRepetir = s => {
  const vistos = new Set();
  return s
    .split(', ')
    .filter(x => {
      const k = x.trim().toLowerCase();
      return !vistos.has(k) && vistos.add(k);
    })
    .join(', ');
};
cv.sections = cv.sections.map(([t, items]) => [
  limpiar(t),
  (items || []).map(it => it.map(limpiar)).map(it => (it[0] === 'kv' ? [it[0], it[1], sinRepetir(it[2] || '')] : it)),
]);

const lista = a => (a && a.length ? a.map(x => `- ${x}`).join('\n') : `- ${T('informe.ninguno')}`);
const motorTexto = $('Obtener entradas').first().json.motor === 'claude_code' ? T('informe.motor_cc') : T('informe.motor_api');

if (ordenar) {
  // El texto importado no tiene entradas para comparar: se controla término por término, y que las empresas existan
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const textos = [cv.name, ...cv.contact, cv.headline, ...cv.sections.flatMap(([, items]) => items.flatMap(it => it.slice(1)))];
  const sospechosos = terminosAjenos({ textos, fuente: f.fuenteTexto, mirarMayusculas: lang === 'es', terminosEn }).map(x => x.palabra);
  for (const [, items] of cv.sections)
    for (const it of items)
      if (it[0] === 'job' && !norm(f.fuenteTexto).includes(norm(it[2] || it[1])))
        sospechosos.push(T('informe.empresa_rara', { empresa: it[2] }));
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
  const informe = `# ${T('informe.titulo_ordenar')}

**${T('informe.cv_fuente')}:** ${f.origenCv}
**${T('informe.motor')}:** ${motorTexto}
**${T('informe.fecha')}:** ${o.carpeta.split('/salidas/')[1].slice(0, 10)}

${T('informe.ordenar_pie')}

## ${T('informe.ajenos')}
${sospechosos.length ? lista(sospechosos) : `- ${T('informe.ninguno_punto')}`}

## ${T('informe.perdidas')}
${perdidas.length ? lista(perdidas.slice(0, 60)) : `- ${T('informe.sin_perdidas')}`}

## ${T('informe.decisiones')}
${lista(inf.cambios)}

## ${T('informe.consejos')}
${lista(inf.consejos)}
`;
  const respuesta = {
    ok: true,
    modo: 'ordenar',
    md,
    idioma: { cv: lang, nombre: L.nombre },
    sospechosos,
    perdidas: perdidas.slice(0, 60),
    cambios: inf.cambios || [],
    consejos: inf.consejos || [],
    informe,
    carpeta: o.carpeta.split('/salidas/')[1],
    carpetaVisible: c.carpetaVisible,
    archivos: nombresArchivos(base),
  };
  return [
    {
      json: {
        respuesta,
        carpeta: o.carpeta,
        base,
        comandoMkdir: c.comandoMkdir,
        comando: c.comando,
        sospechosos,
        archivos: [
          { nombre: 'cv.json', contenido: JSON.stringify(cv, null, 1), mime: 'application/json' },
          { nombre: 'informe.md', contenido: informe, mime: 'text/markdown' },
          ...archivosTexto(cv, base),
        ],
      },
    },
  ];
}

// Frases del aviso que le hablaban a una IA (03_ats.js)
const ordenes = o.ordenes || [];
// Control entrada por entrada contra el CV fuente. v.cv ya viene con las fechas y empresas repuestas y sin entradas inventadas.
const v = validarCv({
  cv,
  cvBase: f.cvBase,
  fuenteTexto: f.fuenteTexto,
  noTengo: f.noTengo,
  lang,
  langFuente: detectarIdioma(f.fuenteTexto).idioma || 'es',
  modo,
  avisoConOrdenes: ordenes.some(x => x.tipo === 'orden'),
  oferta: traducir ? '' : `${o.oferta.titulo} ${o.oferta.empresa}`,
  terminosEn,
  textoDeCv,
  T,
});
const sospechosos = v.sospechosos;
const control = {
  alertas: v.alertas,
  corregidos: v.corregidos,
  sacados: v.sacados,
  omitidos: v.omitidos,
  cambios: v.cambios,
  mismoIdioma: v.mismoIdioma,
  rojas: v.rojas,
  amarillas: v.amarillas,
};
// En el informe estas líneas van sin negrita
const sinMarcas = s => s.replace(/\*\*/g, '');
const alertasDe = nivel =>
  v.alertas
    .filter(a => a.nivel === nivel)
    .map(a => `${a.donde}: ${a.motivos.map(m => m.texto).join('. ')}`)
    .concat(v.omitidos.filter(x => x.nivel === nivel).map(x => sinMarcas(T('control.omitido', { tipo: x.tipo, texto: x.texto }))));
const informeControl = `## ${T('informe.revisar')}
${v.rojas ? lista(alertasDe('rojo')) : `- ${T('informe.nada_rojo')}`}

## ${T('informe.mirar')}
${v.amarillas ? lista(alertasDe('amarillo')) : `- ${T('informe.nada')}`}

## ${T('informe.corregi')}
${lista([
  ...v.corregidos.map(c =>
    sinMarcas(T('control.corregido', { entrada: c.entrada, campo: c.campo.toLowerCase(), habia: c.habia, quedo: c.quedo })).replace(
      /\.$/,
      '',
    ),
  ),
  ...v.sacados.map(x => `${sinMarcas(T('control.sacado', { tipo: x.tipo }))} ${x.texto.split('\n').join(' / ')}`),
])}

${T('informe.limite')}`;

if (traducir) {
  const base = `${slugArchivo(nombrePropio(cv.name))}_${o.base}${L.sufijo}`;
  const c = comandos(o.sistema, o.proyecto, o.carpeta, base);
  const hoy = o.carpeta.split('/salidas/')[1].slice(0, 10);
  const informe = `# ${T('informe.titulo_traducir')}

**${T('idioma.titulo')}:** ${nombreIdioma}
**${T('informe.cv_fuente')}:** ${f.origenCv}
**${T('informe.motor')}:** ${motorTexto}
**${T('informe.fecha')}:** ${hoy}

${informeControl}

## ${T('informe.decisiones_traduccion')}
${lista(inf.cambios)}

## ${T('informe.consejos')}
${lista(inf.consejos)}
`;
  const respuesta = {
    ok: true,
    modo: 'traducir',
    idioma: { cv: lang, nombre: L.nombre },
    sospechosos,
    control,
    md: aMarkdown(v.cv),
    base,
    cambios: inf.cambios || [],
    consejos: inf.consejos || [],
    informe,
    carpeta: o.carpeta.split('/salidas/')[1],
    carpetaVisible: c.carpetaVisible,
    archivos: nombresArchivos(base),
  };
  return [
    {
      json: {
        respuesta,
        carpeta: o.carpeta,
        base,
        comandoMkdir: c.comandoMkdir,
        comando: c.comando,
        sospechosos,
        archivos: [
          { nombre: 'cv.json', contenido: JSON.stringify(v.cv, null, 1), mime: 'application/json' },
          { nombre: 'informe.md', contenido: informe, mime: 'text/markdown' },
          ...archivosTexto(v.cv, base),
        ],
      },
    },
  ];
}

// Cobertura: de las palabras del aviso que tiene tu CV fuente, cuántas quedaron en el CV adaptado
const cob = cobertura({ aviso: o.cobertura.terminos.map(t => t.enAviso).join('\n'), fuente: f.fuenteTexto, adaptado: textoDeCv(v.cv) });
const perfil = o.perfil;

const empresa = o.oferta.empresa || inf.empresa || T('campo.empresa');
const base = `${slugArchivo(nombrePropio(cv.name))}_${o.base}${L.sufijo}`;
const c = comandos(o.sistema, o.proyecto, o.carpeta, base);
const hoy = o.carpeta.split('/salidas/')[1].slice(0, 10);

const informe = `# ${T('informe.titulo')}

**${T('informe.oferta')}:** ${o.oferta.titulo}
**${T('campo.empresa')}:** ${empresa}
**${T('informe.origen')}:** ${o.origen}${o.url ? ` (${o.url})` : ''}
**${T('informe.cv_fuente')}:** ${f.origenCv}
**${T('cv.idioma')}:** ${nombreIdioma}${o.idioma.elegido === 'auto' ? ` ${T('informe.idioma_aviso')}` : ` ${T('informe.idioma_elegido')}`}
**${T('informe.motor')}:** ${motorTexto}
**${T('informe.fecha')}:** ${hoy}

## ${T('ats.detectado')}: ${o.ats}${o.ats_tipo === 'portal' ? ` ${T('informe.portal')}` : ''}
- ${T('informe.confianza')}: ${T(`confianza.${o.ats_confianza}`)}
${o.portal && o.portal !== o.ats ? `- ${T('informe.publicada')}: ${o.portal}\n` : ''}${o.enlace_postulacion ? `- ${T('ats.enlace')} ${o.enlace_postulacion}\n` : ''}- ${T('ats.evidencia')}:
${o.ats_evidencia.length ? o.ats_evidencia.map(x => `  - ${x}`).join('\n') : `  - ${T('informe.sin_evidencia')}`}
${o.otros_ats.length ? `- ${T('informe.otras_senales')}: ${o.otros_ats.join(', ')}\n` : ''}- ${T('informe.consejo')}: ${o.ats_tips}
- ${T('informe.perfil')}: ${perfil.nombre}. ${perfil.resumen}
- ${T('informe.archivo')}: ${perfil.aviso_formato}

## ${T('informe.cobertura')}
${
  cob.total
    ? `- ${T('informe.cob_total', { total: cob.total, tenes: cob.tenes })}
- ${T('informe.cob_quedaron', { quedaron: cob.quedaron, tenes: cob.tenes })}${cob.porcentaje === null ? '' : ` (${cob.porcentaje} %)`}.
${cob.perdidos.length ? `- ${T('informe.cob_perdidas', { palabras: cob.perdidos.join(', ') })}\n` : ''}${cob.faltan.length ? `- ${T('informe.cob_faltan', { palabras: cob.faltan.join(', ') })}\n` : ''}`
    : `- ${T('informe.cob_ninguna')}\n`
}
## ${T('informe.avisos')}
${lista(o.avisos)}
${
  ordenes.length
    ? `
## ${T('informe.ordenes')}
${lista(ordenes.map(x => `"${x.texto}"${x.oculto ? ` (${T('ordenes.escondida')})` : ''}`))}
`
    : ''
}
${informeControl}

## ${T('informe.cubiertas')}
${lista(inf.palabras_clave_cubiertas)}

## ${T('informe.faltantes')}
${lista(inf.palabras_clave_faltantes)}

## ${T('informe.cambios')}
${lista(inf.cambios)}

## ${T('informe.consejos')}
${lista(inf.consejos)}
`;

const respuesta = {
  ok: true,
  modo: 'adaptar',
  ats: o.atsInfo,
  oferta: { titulo: o.oferta.titulo, empresa, ubicacion: o.oferta.ubicacion },
  avisos: o.avisos,
  ordenes,
  sospechosos,
  control,
  cobertura: cob,
  perfil,
  idioma: { ...o.idioma, nombre: L.nombre },
  cubiertas: inf.palabras_clave_cubiertas || [],
  faltantes: inf.palabras_clave_faltantes || [],
  cambios: inf.cambios || [],
  consejos: inf.consejos || [],
  informe,
  md: aMarkdown(v.cv),
  base,
  carpeta: o.carpeta.split('/salidas/')[1],
  carpetaVisible: c.carpetaVisible,
  archivos: nombresArchivos(base),
};
return [
  {
    json: {
      respuesta,
      carpeta: o.carpeta,
      base,
      comandoMkdir: c.comandoMkdir,
      comando: c.comando,
      ats: o.ats,
      sospechosos,
      archivos: [
        { nombre: 'cv.json', contenido: JSON.stringify(v.cv, null, 1), mime: 'application/json' },
        { nombre: 'informe.md', contenido: informe, mime: 'text/markdown' },
        // Para "Mis postulaciones" (scripts/postulaciones.js)
        {
          nombre: 'postulacion.json',
          contenido:
            JSON.stringify(
              {
                empresa: o.oferta.empresa || inf.empresa || '',
                puesto: o.oferta.titulo || inf.puesto || '',
                url: o.url || '',
                ats: o.ats_tipo === 'ninguno' ? '' : o.ats || '',
                cv: `${base}.pdf`,
                estado: 'generada',
                enviada: '',
              },
              null,
              2,
            ) + '\n',
          mime: 'application/json',
        },
        // El aviso como lo leyó el flujo: las ofertas se dan de baja y sirve para preparar la entrevista
        {
          nombre: 'aviso.txt',
          contenido: [o.oferta.titulo, empresa, o.oferta.ubicacion, o.url, '', o.oferta.descripcion]
            .filter((x, k) => x || k === 4)
            .join('\n'),
          mime: 'text/plain',
        },
        ...archivosTexto(v.cv, base),
      ],
    },
  },
];
