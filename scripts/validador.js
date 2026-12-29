// Control anti-invento: compara el CV que devolvió la IA con el CV fuente, entrada por entrada, sin usar IA.
// Repone lo que no se puede tocar (empresa, institución, fechas), saca las entradas inventadas y marca el resto para revisar.
// Lo usan "Validar respuesta" (se inyecta en /*VALIDADOR*/), pruebas\probar_validador.js y la demo web.
// Sin dependencias: corre en el nodo Code de n8n, en Node y en el navegador. Las funciones del diccionario
// (terminosEn y textoDeCv, de cobertura.js) entran como parámetro.
const { sinAcentos } = require('./comunes.js');

const { validarCv, terminosAjenos } = (() => {
  const norm = s => sinAcentos(s).toLowerCase();
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Palabra completa (no substring): "Go" no matchea dentro de "código"; acepta plural simple (APIs -> API)
  const tienePalabra = (textoNorm, palabra) => {
    const n = norm(palabra);
    const prueba = t => new RegExp(`(^|[^a-z0-9])${escRe(t)}($|[^a-z0-9])`).test(textoNorm);
    return prueba(n) || (n.length > 3 && /s$/.test(n) && prueba(n.slice(0, -1)));
  };

  // ---------- Términos técnicos que no están en el CV fuente ----------
  const TECH = new Set([
    'react',
    'java',
    'python',
    'docker',
    'kubernetes',
    'azure',
    'aws',
    'gcp',
    'node',
    'vue',
    'spring',
    'django',
    'laravel',
    'php',
    'ruby',
    'go',
    'golang',
    'kotlin',
    'swift',
    'flutter',
    'terraform',
    'linux',
    'mongodb',
    'postgresql',
    'oracle',
    'redis',
    'kafka',
    'graphql',
    'blazor',
    'razor',
    'mvc',
    'entity',
    'linq',
    'dapper',
    'bootstrap',
    'tailwind',
    'sass',
    'figma',
    'postman',
    'swagger',
    'cypress',
    'playwright',
    'appium',
    'sap',
    'abap',
    'salesforce',
    'excel',
    'nestjs',
    'express',
    'nextjs',
    'redux',
    'rabbitmq',
    'microservicios',
    'microservices',
    'mcp',
    'langchain',
    'llm',
    'llms',
    'rag',
    'scrum',
    'kanban',
    'jenkins',
    'git',
  ]);
  const IGNORAR = new Set(['jr', 'jr.', 'junior', 'trainee']);
  // Niveles de idioma ("B2"): los controla niveles(), que sabe qué nivel tiene cada idioma
  const esNivel = w => /^[abc][12]\+?$/i.test(w);

  function terminosAjenos({ textos, fuente, mirarMayusculas, terminosEn }) {
    const fuenteNorm = norm(fuente);
    const enFuente = new Set(terminosEn(fuente).map(t => t.nombre));
    // Términos del diccionario que tiene el CV fuente: cuentan como propios en cualquier idioma ("microservices" / "microservicios")
    const deLaFuente = w => terminosEn(w).some(t => enFuente.has(t.nombre));
    const out = []; // [{ palabra, fuerte }]: fuerte = false si lo único raro es la mayúscula
    const sumar = (palabra, fuerte) => {
      const ya = out.find(x => norm(x.palabra) === norm(palabra));
      if (ya) ya.fuerte = ya.fuerte || fuerte;
      else out.push({ palabra, fuerte });
    };
    const enCv = w => tienePalabra(fuenteNorm, w) || deLaFuente(w);
    const conForma = w => /.[A-Z]/.test(w) || /\d/.test(w) || /[#+.\/]/.test(w) || TECH.has(norm(w));
    for (const t of textos) {
      const s = String(t);
      for (const m of s.matchAll(/[A-Za-zÁÉÍÓÚÜáéíóúüÑñ0-9#+./-]+/g)) {
        const w = m[0].replace(/^[./-]+|[.,/-]+$/g, '');
        // Los números solos, fechas y niveles tienen su propio control
        if (w.length < 2 || !/[A-Za-z]/.test(w) || IGNORAR.has(norm(w)) || esNivel(w)) continue;
        const antes = s.slice(0, m.index).trimEnd();
        const inicioFrase = antes === '' || /[.:;!?|]$/.test(antes);
        const mayuscula = mirarMayusculas && /^[A-ZÁÉÍÓÚ]/.test(w) && !inicioFrase;
        if (enCv(w)) continue;
        // "Object-Oriented" o "QA-Focused": se mira cada parte, el guión no lo hace técnico
        const fuerte =
          w.includes('-') && !TECH.has(norm(w)) ? w.split('-').some(x => x.length > 1 && conForma(x) && !enCv(x)) : conForma(w);
        if (fuerte || mayuscula) sumar(w, fuerte);
      }
    }
    for (const t of terminosEn(textos.join('\n'))) if (!enFuente.has(t.nombre)) sumar(t.forma, true);
    return out;
  }

  // ---------- Números, también en letras ----------
  const EN_LETRAS = {
    es: {
      dos: '2',
      tres: '3',
      cuatro: '4',
      cinco: '5',
      seis: '6',
      siete: '7',
      ocho: '8',
      nueve: '9',
      diez: '10',
      once: '11',
      doce: '12',
      docena: '12',
      quince: '15',
      veinte: '20',
      treinta: '30',
      cuarenta: '40',
      cincuenta: '50',
      cien: '100',
      cientos: '100',
      mil: '1000',
      miles: '1000',
      mitad: 'mitad',
      doble: 'doble',
      triple: 'triple',
      duplique: 'doble',
      triplique: 'triple',
    },
    en: {
      two: '2',
      three: '3',
      four: '4',
      five: '5',
      six: '6',
      seven: '7',
      eight: '8',
      nine: '9',
      ten: '10',
      eleven: '11',
      twelve: '12',
      dozen: '12',
      dozens: '12',
      fifteen: '15',
      twenty: '20',
      thirty: '30',
      forty: '40',
      fifty: '50',
      hundred: '100',
      hundreds: '100',
      thousand: '1000',
      thousands: '1000',
      half: 'mitad',
      halved: 'mitad',
      double: 'doble',
      doubled: 'doble',
      triple: 'triple',
      tripled: 'triple',
    },
  };
  // [{ valor, texto, antes }]. No cuenta los que son parte de un nombre (HTML5, B1, OAuth2)
  // En un texto compuesto (NFC), norm() no cambia el largo: el mismo índice sirve para mostrar lo que se escribió, con tildes
  const original = (texto, i, largo) =>
    String(texto)
      .normalize('NFC')
      .slice(i, i + largo)
      .trim();
  function numerosDe(texto, lang) {
    const s = norm(texto);
    const out = [];
    for (const m of s.matchAll(/(?<![a-z0-9.,/#+])\d+(?:[.,/]\d+)*(?:\s?%)?(?![a-z0-9#])/g)) {
      const antes = (s.slice(0, m.index).match(/([a-z0-9.#+]+)\s*$/) || [])[1] || '';
      out.push({ valor: m[0].replace(/\s/g, ''), texto: original(texto, m.index, m[0].length), antes });
    }
    const mapa = EN_LETRAS[lang] || {};
    for (const m of s.matchAll(/[a-z]+/g))
      if (Object.prototype.hasOwnProperty.call(mapa, m[0]))
        out.push({ valor: mapa[m[0]], texto: original(texto, m.index, m[0].length), antes: '' });
    return out;
  }
  function conjuntoNumeros(texto, lang) {
    const set = new Set();
    for (const n of numerosDe(texto, lang)) {
      set.add(n.valor);
      // "03/2025" respalda también "2025"; "03" no respalda "3 años"
      if (/^\d{2}\/\d{4}$/.test(n.valor)) set.add(n.valor.slice(3));
    }
    return set;
  }
  // "3 años de experiencia", "tres años", "3+ years"
  function aniosDe(texto, lang) {
    const out = [];
    for (const m of norm(texto).matchAll(/(\d+|[a-z]+)\s*\+?\s*(?:anos|years?|yrs)(?![a-z])/g)) {
      const v = /^\d+$/.test(m[1]) ? m[1] : m[1] === 'un' || m[1] === 'one' ? '1' : (EN_LETRAS[lang] || {})[m[1]];
      if (v) out.push({ valor: v, texto: original(texto, m.index, m[0].length) });
    }
    return out;
  }

  // ---------- Idiomas y su nivel ----------
  const LENGUAS = {
    espanol: 'espanol|castellano|spanish',
    ingles: 'ingles|english',
    portugues: 'portugues|portuguese',
    frances: 'frances|french',
    italiano: 'italiano|italian',
    aleman: 'aleman|german',
    chino: 'chino|mandarin|chinese',
    japones: 'japones|japanese',
  };
  const NIVELES = [
    ['a1', /\ba1\b/],
    ['a2', /\ba2\b/],
    ['b1', /\bb1\b/],
    ['b2', /\bb2\b/],
    ['c1', /\bc1\b/],
    ['c2', /\bc2\b/],
    ['nativo', /\bnativ[oae]\b|\bmother tongue\b|\blengua materna\b/],
    ['bilingue', /\bbiling(ue|ual)\b/],
    ['fluido', /\bfluid[oa]\b|\bfluent\b/],
    ['experto', /\bproficient\b|\bproficiency\b|\bprofesional\b|\bprofessional\b/],
    ['avanzado', /\bavanzad[oa]\b|\badvanced\b/],
    ['intermedio_alto', /\bintermedi[oa][ -]alt[oa]\b|\bupper[ -]intermediate\b/],
    ['intermedio', /\bintermedi[oa]\b(?![ -]alt)|(?<!upper[ -])\bintermediate\b/],
    ['basico', /\bbasic[oa]?\b|\belementary\b|\bbeginner\b|\binicial\b/],
    ['tecnico', /\btecnic[oa]\b|\btechnical\b/],
  ];
  // Lo que se puede decir en palabras a partir de un nivel del marco europeo (al revés no: "intermedio" no prueba un B2)
  const EQUIVALE = {
    a1: ['basico'],
    a2: ['basico'],
    b1: ['intermedio'],
    b2: ['intermedio', 'intermedio_alto'],
    c1: ['avanzado', 'fluido'],
    c2: ['avanzado', 'fluido', 'experto'],
  };
  const nivelVisible = (x, T) => (/^[abc][12]$/.test(x) ? x.toUpperCase() : T(`nivel.${x}`));
  function nivelesDe(textos) {
    const out = new Map();
    for (const t of textos) {
      const s = norm(t);
      for (const [lengua, formas] of Object.entries(LENGUAS)) {
        for (const m of s.matchAll(new RegExp(`(?<![a-z])(?:${formas})(?![a-z])`, 'g'))) {
          // El nivel va cerca y en la misma frase: "inglés intermedio (B1)", "fluent English"
          const cerca =
            s
              .slice(0, m.index)
              .split(/[.;,|\n]/)
              .pop()
              .slice(-22) +
            ' ' +
            s
              .slice(m.index)
              .split(/[.;|\n]/)[0]
              .slice(0, 60);
          const set = out.get(lengua) || new Set();
          for (const [nivel, re] of NIVELES) if (re.test(cerca)) set.add(nivel);
          out.set(lengua, set);
        }
      }
    }
    return out;
  }

  // ---------- Seniority, títulos y verbos de liderazgo ----------
  const SENIORITY = [
    ['semi_senior', /\b(ssr|semi[ -]?senior|mid[ -]?level)\b/, true],
    ['senior', /(?<!semi[ -]?)\b(senior|sr)\b/, true],
    ['lider', /\b(lider|lideresa|leader|tech lead|team lead)\b/, true],
    ['jefe', /\b(jef[ea]|gerente|manager|head of)\b/, true],
    ['experto', /\b(expert[oa]?|especialista|specialist)\b/, true],
    ['arquitecto', /\b(arquitect[oa]|architect)\b/, false],
    ['principal', /\b(principal|staff|lead)\b/, false],
  ]; // el tercer valor dice si también se mira en el perfil: "mi objetivo principal" no es un cargo
  const TITULOS = [
    ['licenciatura', /\blicenciad[oa]\b|\blicenciatura\b|\bbachelor/],
    ['posgrado', /\bmagister\b|\bmaestria\b|\bmaster'?s\b|\bmba\b|\bposgrado\b|\bpostgraduate\b/],
    ['doctorado', /\bdoctorado\b|\bphd\b|\bph\.d/],
    ['ingenieria', /\bingenier[oa] en\b|\bingenieria en\b|\bengineering (degree|student)\b|\bdegree in [a-z ]*engineering\b/],
  ];
  const EN_CURSO =
    /\ben curso\b|\ben tramite\b|\bestudiante\b|\bactualidad\b|\bpresente\b|\bin progress\b|\bongoing\b|\bpending\b|\bexpected\b|\bstudent\b|\bpresent\b|\bcurrent/;
  const VERBOS = [
    ['liderar', /\blider\w*|\bencabe[zc]\w+|\bdirig\w+|\bled\b|\bleading\b|\bleadership\b|\bheaded\b|\bspearheaded\b/],
    ['coordinar', /\bcoordin\w+/],
    ['a_cargo', /\ba cargo\b|\bresponsable\b|\bresponsible for\b|\bin charge\b|\bowned\b|\bownership\b/],
    ['capacitar', /\bcapacit\w+|\bmentor\w*|\bcoach\w*|\btrained\b|\bentren[eoa]\w*/],
    ['disenar', /\barquitect\w+|\barchitect\w*|\bdisen\w+|\bdesign\w*/],
  ];

  // ---------- Partes del CV ----------
  const TIPOS = new Set(['p', 'kv', 'job', 'proj', 'edu', 'b']);
  const ENTRADA = new Set(['job', 'proj', 'edu']);
  const esCursos = t => /CURSO|CERTIFIC|COURSE/i.test(t);
  // Cada job/proj/edu con sus viñetas es una entrada; el resto son ítems sueltos
  function partes(cv) {
    const entradas = [];
    const sueltos = [];
    for (const [titulo, items] of cv.sections) {
      let actual = null;
      for (const it of items) {
        if (ENTRADA.has(it[0])) {
          actual = { tipo: it[0], seccion: titulo, item: it, hijos: [], orden: entradas.length };
          entradas.push(actual);
        } else if (actual) actual.hijos.push(it);
        else sueltos.push({ seccion: titulo, item: it });
      }
    }
    return { entradas, sueltos };
  }
  const textoItem = it => (it[0] === 'kv' ? `${it[1]}: ${it[2]}` : it.slice(1).filter(Boolean).join(' | '));
  const textoEntrada = e => [textoItem(e.item), ...e.hijos.map(textoItem)].join('\n');
  const rotulo = e => (e.tipo === 'proj' ? e.item[1].split(' | ')[0] : [e.item[1], e.item[2]].filter(Boolean).join(', '));

  const VACIAS = new Set([
    'para',
    'desde',
    'hasta',
    'sobre',
    'entre',
    'como',
    'con',
    'del',
    'los',
    'las',
    'una',
    'the',
    'and',
    'for',
    'with',
    'from',
    'que',
    'por',
    'sus',
  ]);
  const palabras = s => (norm(s).match(/[a-z0-9#+]+/g) || []).filter(w => w.length > 2 && !VACIAS.has(w));
  const raices = s => new Set(palabras(s).map(w => w.slice(0, 5)));
  const parecido = (a, b) => {
    // 0 a 1: palabras en común sobre el texto más corto
    const x = raices(a),
      y = raices(b);
    if (!x.size || !y.size) return 0;
    let n = 0;
    for (const w of x) if (y.has(w)) n++;
    return n / Math.min(x.size, y.size);
  };
  const oraciones = s =>
    String(s)
      .split(/\n+|(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/)
      .map(x => x.trim())
      .filter(Boolean);
  // Un CV no dice "no": si aparece y el tuyo no lo tenía, puede dar vuelta el sentido ("no me gusta trabajar en equipo")
  const NIEGA = /(?<![a-z])(no|nunca|jamas|tampoco|not|never|cannot|(?:do|does|did|is|are|was|has|have|ca|wo)n't)(?![a-z])/;
  const ACTUAL = /actualidad|presente?\b|current|en curso|in progress|ongoing/;
  const claveFecha = s =>
    norm(s)
      .replace(ACTUAL, 'hoy')
      .replace(/[^a-z0-9]+/g, '');

  // Empareja las entradas de un tipo: primero las que más se parecen, una con una
  function emparejar(fuente, nuevas, mismoIdioma, terminosEn) {
    const pares = new Map();
    const terminos = e => new Set(terminosEn(textoEntrada(e)).map(t => t.nombre));
    const candidatos = [];
    for (const n of nuevas)
      for (const f of fuente) {
        if (n.tipo !== f.tipo) continue;
        const fechas = claveFecha(n.item[3]) && claveFecha(n.item[3]) === claveFecha(f.item[3]) ? 1 : 0;
        const contenido = parecido(n.hijos.map(textoItem).join('\n'), f.hijos.map(textoItem).join('\n'));
        const tn = terminos(n),
          tf = terminos(f);
        const tec = tn.size && tf.size ? [...tn].filter(x => tf.has(x)).length / Math.max(tn.size, tf.size) : 0;
        let puntos, alcanza;
        if (n.tipo === 'proj') {
          const nombre = parecido(n.item[1].split(' | ')[0], f.item[1].split(' | ')[0]);
          puntos = nombre * 3 + contenido + tec;
          // Con otro nombre solo puede ser el mismo proyecto si se tradujo: tiene que coincidir la tecnología
          alcanza = nombre >= 0.6 || (mismoIdioma ? nombre >= 0.3 && contenido >= 0.5 : tec >= 0.5);
        } else {
          const lugar = parecido(n.item[2] || n.item[1], f.item[2] || f.item[1]);
          const nombre = parecido(n.item[1], f.item[1]);
          puntos = lugar * 3 + fechas * 1.5 + nombre + contenido + tec * 0.5;
          alcanza = lugar >= 0.6 || (fechas && (nombre >= 0.6 || contenido >= 0.6 || (!mismoIdioma && tec >= 0.5)));
        }
        if (alcanza) candidatos.push({ n, f, puntos: puntos - Math.abs(n.orden - f.orden) * 0.01 });
      }
    const usadas = new Set();
    for (const c of candidatos.sort((a, b) => b.puntos - a.puntos)) {
      if (pares.has(c.n) || usadas.has(c.f)) continue;
      pares.set(c.n, c.f);
      usadas.add(c.f);
    }
    return { pares, faltan: fuente.filter(f => !usadas.has(f)) };
  }

  // Copia del CV que devolvió la IA con todos los ítems completos: cada tipo con sus campos, y lo que no se reconoce, como párrafo
  function conForma(cv) {
    const completar = it => {
      const n = { job: 4, edu: 4, proj: 3, kv: 3 }[it[0]] || 2;
      const r = it.slice(0, n).map(x => String(x == null ? '' : x));
      while (r.length < n) r.push('');
      return r;
    };
    return {
      ...cv,
      headline: String(cv.headline || ''),
      sections: cv.sections.map(([t, items]) => [
        String(t),
        (items || [])
          .filter(it => Array.isArray(it) && it.length > 1)
          .map(it => completar(TIPOS.has(it[0]) ? it : ['p', it.slice(1).join(' | ')])),
      ]),
    };
  }

  // 1) Entradas que no salen de ninguna del CV fuente: se sacan de nuevo.sections con sus viñetas. Devuelve lo que sacó
  function sacarInventadas({ nuevo, entradas, pares, T }) {
    const sacados = [];
    const aSacar = new Set();
    for (const e of entradas) {
      if (pares.has(e)) continue;
      sacados.push({ tipo: T(`entrada.${e.tipo}`), texto: textoEntrada(e) });
      aSacar.add(e.item);
      e.hijos.forEach(h => aSacar.add(h));
    }
    nuevo.sections = nuevo.sections.map(([t, items]) => [t, items.filter(it => !aSacar.has(it))]).filter(([, items]) => items.length);
    return sacados;
  }

  // 3) Datos que la IA no puede cambiar: vuelven a los del CV fuente, sobre los mismos ítems. Devuelve lo que corrigió
  function reponerDatos({ pares, mismoIdioma, lang, T }) {
    const corregidos = [];
    const hoy = s =>
      lang === 'en' ? s.replace(/actualidad|presente|en curso/i, 'Present') : s.replace(/\bpresent\b|\bcurrent\b/i, 'Actualidad');
    const reponer = (e, i, valor, campo, textoFuente) => {
      const habia = e.item[i];
      e.item[i] = valor;
      // Pasar "(en curso)" de la fecha al título no cambia nada: solo se avisa si había algo que tu CV no dice en esa entrada
      const propias = new Set(palabras(textoFuente));
      const igual =
        campo === 'fechas'
          ? (habia.match(/\d+/g) || []).join() === (valor.match(/\d+/g) || []).join() &&
            ACTUAL.test(norm(habia)) === ACTUAL.test(norm(valor))
          : palabras(habia).every(w => propias.has(w));
      if (habia && !igual)
        corregidos.push({
          entrada: rotulo(e),
          campo: T(`campo.${campo}`),
          habia: habia || T('control.vacio'),
          quedo: valor || T('control.vacio'),
        });
    };
    for (const [e, f] of pares) {
      if (e.tipo === 'proj') {
        if (mismoIdioma) {
          const [, ...resto] = e.item[1].split(' | ');
          const habia = e.item[1].split(' | ')[0];
          const nombre = f.item[1].split(' | ')[0];
          e.item[1] = [nombre, ...resto].join(' | ');
          if (palabras(habia).join(' ') !== palabras(nombre).join(' '))
            corregidos.push({ entrada: nombre, campo: T('campo.proyecto'), habia, quedo: nombre });
          reponer(e, 2, f.item[2], 'contexto', textoItem(f.item));
        }
        continue;
      }
      if (mismoIdioma) reponer(e, 1, f.item[1], e.tipo === 'job' ? 'puesto' : 'titulo', textoItem(f.item));
      reponer(e, 2, f.item[2], e.tipo === 'job' ? 'empresa' : 'institucion', textoItem(f.item));
      reponer(e, 3, hoy(f.item[3]), 'fechas', textoItem(f.item));
    }
    return corregidos;
  }

  const rojo = (tipo, texto) => ({ nivel: 'rojo', tipo, texto });
  const amarillo = (tipo, texto) => ({ nivel: 'amarillo', tipo, texto });

  // Lo que dice el CV fuente, ya preparado para comparar
  function leerFuente({ cvBase, fuenteTexto, langFuente, terminosEn }) {
    const visibleFuente = [cvBase.headline, ...cvBase.sections.flatMap(([t, items]) => [t, ...items.map(textoItem)])].join('\n');
    // Todo lo que dice el CV fuente, con el contacto y el nombre: para no marcar "LinkedIn" o la ciudad
    const todaFuente = [fuenteTexto, visibleFuente, cvBase.name, ...(cvBase.contact || [])].join('\n');
    return {
      visible: visibleFuente,
      toda: todaFuente,
      norm: norm(todaFuente),
      terminos: new Set(terminosEn(todaFuente).map(t => t.nombre)),
      numeros: conjuntoNumeros(visibleFuente, langFuente),
    };
  }

  // 4) Lo que hay que mirar a mano. Devuelve:
  //    revisar(texto, {...}): los motivos para mirar un texto. respaldo(frase): si la frase no sale del CV. sospechosos: se llena al revisar
  function crearRevisor({ F, fuente: suCv, oferta, noTengo, lang, langFuente, mismoIdioma, avisoConOrdenes, terminosEn, T }) {
    const { visible: visibleFuente, toda: todaFuente, norm: fuenteNorm, terminos: deLaFuente } = suCv;
    const ofertaNorm = norm(oferta);
    // "Dos proyectos": contar lo que hay en tu CV no es inventar, pero conviene mirarlo
    const n = t => F.entradas.filter(e => e.tipo === t).length;
    const cuentas = new Set([n('job'), n('edu'), n('proj'), n('job') + n('proj')].filter(x => x > 1).map(String));
    const aniosCv = new Set(aniosDe(visibleFuente, langFuente).map(a => a.valor));
    const nivelesCv = nivelesDe(visibleFuente.split('\n'));
    const sospechosos = [];
    // Palabras de NO_TENGO que no están en el diccionario ni en el CV
    const vedadas = [
      ...new Set(
        noTengo.flatMap(
          l =>
            String(l)
              .split(':')[0]
              .match(/[A-ZÁÉÍÓÚ][\p{L}\d#+.]+/gu) || [],
        ),
      ),
    ]
      .map(w => w.replace(/\.$/, ''))
      .filter(w => w.length > 1 && !/^(no|sin|solo|nada|ni|la|el|los|las|mi|experiencia|decir)$/i.test(w) && !tienePalabra(fuenteNorm, w));

    // Una frase que no sale del CV, aunque no nombre tecnologías ni números. Compara palabras: solo sirve en el mismo idioma
    const base = raices(todaFuente);
    const respaldo = texto => {
      const r = [...raices(texto)];
      const propias = r.filter(x => base.has(x)).length;
      if (!mismoIdioma || r.length < 2) return null;
      if (!propias) return { nivel: 'rojo', tipo: 'sin_respaldo', texto: T('control.sin_respaldo', { texto }) };
      return r.length >= 4 && propias / r.length < 0.4
        ? { nivel: avisoConOrdenes ? 'rojo' : 'amarillo', tipo: 'poco_respaldo', texto: T('control.poco_respaldo', { texto }) }
        : null;
    };
    const niegaFuente = oraciones(visibleFuente).filter(x => NIEGA.test(norm(x)));

    // Tecnologías y nombres que tu CV no tiene, y los de NO_TENGO
    const deTerminos = (texto, { titular }) => {
      const motivos = [];
      const encontrados = terminosAjenos({
        textos: texto.split('\n'),
        fuente: todaFuente,
        mirarMayusculas: mismoIdioma && lang === 'es',
        terminosEn,
      });
      // Una palabra común con mayúscula en el titular (el puesto que se busca) o que viene del aviso no es un invento técnico
      const suave = x => !x.fuerte && (titular || tienePalabra(ofertaNorm, x.palabra));
      const ajenos = encontrados.filter(x => !suave(x)).map(x => x.palabra);
      const suaves = encontrados.filter(suave).map(x => x.palabra);
      if (suaves.length) motivos.push(amarillo('del_aviso', T('control.del_aviso', { palabras: suaves.join(', ') })));
      for (const w of vedadas) if (tienePalabra(norm(texto), w) && !ajenos.some(x => norm(x) === norm(w))) ajenos.push(w);
      if (ajenos.length) {
        motivos.push(rojo('termino', T('control.no_esta', { palabras: ajenos.join(', ') })));
        for (const w of ajenos) if (!sospechosos.some(x => norm(x) === norm(w))) sospechosos.push(w);
      }
      return motivos;
    };
    // "3 años de experiencia" y cualquier otro número
    const deNumeros = (texto, { entrada, numeros }) => {
      const motivos = [];
      const anios = aniosDe(texto, lang).filter(a => !aniosCv.has(a.valor));
      if (anios.length) motivos.push(rojo('anios', T('control.no_dice', { palabras: anios.map(a => a.texto).join('", "') })));
      const nums = numerosDe(texto, lang).filter(
        x =>
          !numeros.has(x.valor) &&
          !anios.some(a => a.texto.includes(x.texto)) &&
          !(x.antes && fuenteNorm.includes(`${x.antes} ${x.texto}`)),
      ); // ".NET 8" vale si tu CV dice ".NET 8"
      const contados = entrada ? [] : nums.filter(x => cuentas.has(x.valor));
      const sinRespaldo = nums.filter(x => !contados.includes(x));
      if (sinRespaldo.length)
        motivos.push(
          rojo(
            'numero',
            T(entrada ? 'control.numero_entrada' : 'control.numero', { numeros: [...new Set(sinRespaldo.map(x => x.texto))].join(', ') }),
          ),
        );
      if (contados.length)
        motivos.push(amarillo('cuenta', T('control.cuenta', { numeros: [...new Set(contados.map(x => x.texto))].join(', ') })));
      return motivos;
    };
    // Un idioma que no hablás o con más nivel
    const deIdiomas = texto => {
      const motivos = [];
      for (const [lengua, niveles] of nivelesDe(texto.split('\n'))) {
        const tuyos = nivelesCv.get(lengua);
        if (!tuyos) {
          if (niveles.size) motivos.push(rojo('idioma', T('control.idioma', { idioma: T(`lengua.${lengua}`) })));
          continue;
        }
        const vale = new Set([...tuyos, ...[...tuyos].flatMap(x => EQUIVALE[x] || [])]);
        const de = [...niveles].filter(x => !vale.has(x));
        if (de.length)
          motivos.push(
            rojo(
              'idioma',
              T('control.nivel', {
                nivel: de.map(x => nivelVisible(x, T)).join(', '),
                tuyo: [...tuyos].map(x => nivelVisible(x, T)).join(', ') || T('control.sin_nivel'),
              }),
            ),
          );
      }
      return motivos;
    };
    // Semi senior, líder, licenciado: cargos y títulos que tu CV no dice
    const deCargos = (texto, { titular, perfil }) => {
      const motivos = [];
      const n = norm(texto);
      if (titular || perfil)
        for (const [nombre, re, enPerfil] of SENIORITY) {
          if ((titular || enPerfil) && re.test(n) && !re.test(norm(visibleFuente)))
            motivos.push(rojo('seniority', T('control.seniority', { cargo: T(`seniority.${nombre}`) })));
        }
      for (const [nombre, re] of TITULOS)
        if (re.test(n) && !re.test(fuenteNorm)) motivos.push(rojo('titulo', T('control.titulo', { titulo: T(`titulo.${nombre}`) })));
      return motivos;
    };
    // Algo tuyo, pero de otro trabajo o proyecto
    const deMovidos = (texto, { entrada, fuente }) => {
      const motivos = [];
      if (entrada) {
        const propios = new Set(terminosEn(fuente).map(t => t.nombre));
        const movidos = terminosEn(texto)
          .filter(t => !propios.has(t.nombre) && deLaFuente.has(t.nombre))
          .map(t => t.forma);
        if (movidos.length) motivos.push(amarillo('movido', T('control.movido', { palabras: movidos.join(', ') })));
      }
      return motivos;
    };
    // "No tengo...", "lideré": lo que cambia el sentido
    const deSentido = (texto, { entrada, fuente }) => {
      const motivos = [];
      const n = norm(texto);
      for (const x of oraciones(texto))
        if (NIEGA.test(norm(x)) && !niegaFuente.some(y => !mismoIdioma || parecido(x, y) >= 0.5))
          motivos.push(rojo('negacion', T('control.negacion', { texto: x })));
      const verbos = VERBOS.filter(([, re]) => re.test(n) && !re.test(entrada ? norm(fuente) : fuenteNorm)).map(([v]) => v);
      if (verbos.length) motivos.push(amarillo('liderazgo', T('control.verbos', { verbos: verbos.map(v => T(`verbo.${v}`)).join(', ') })));
      return motivos;
    };
    // de: { entrada, fuente, numeros, titular, perfil }. entrada: es un trabajo, proyecto o estudio, y fuente es la suya
    const revisar = (texto, de) => [deTerminos, deNumeros, deIdiomas, deCargos, deMovidos, deSentido].flatMap(f => f(texto, de));
    return { revisar, respaldo, sospechosos };
  }

  // Una sola alerta por entrada, con todos los motivos y el texto fuente
  const alerta = (donde, texto, fuente, motivos) =>
    motivos.length ? [{ nivel: motivos.some(m => m.nivel === 'rojo') ? 'rojo' : 'amarillo', donde, texto, fuente, motivos }] : [];

  // Alertas de cada trabajo, proyecto o estudio, contra la entrada de la que salió
  function alertasDeEntradas({ pares, mismoIdioma, langFuente, modo, revisor, T }) {
    const { revisar, respaldo } = revisor;
    const alertas = [];
    for (const [e, f] of pares) {
      const texto = textoEntrada(e);
      const fuente = textoEntrada(f);
      const motivos = revisar(texto, { entrada: true, fuente, numeros: conjuntoNumeros(fuente, langFuente) });
      if (!mismoIdioma) {
        if (norm(e.item[1]) !== norm(f.item[1])) {
          const cargo = SENIORITY.filter(([, re]) => re.test(norm(e.item[1])) && !re.test(norm(f.item[1])));
          if (e.tipo === 'job' && cargo.length)
            motivos.push({
              nivel: 'rojo',
              tipo: 'seniority',
              texto: T('control.puesto_cargo', { cargo: cargo.map(c => T(`seniority.${c[0]}`)).join(', ') }),
            });
          else
            motivos.push({
              nivel: 'amarillo',
              tipo: 'traducido',
              texto: T(`control.traducido_${e.tipo}`, { antes: f.item[1], ahora: e.item[1] }),
            });
        }
        if (e.tipo === 'edu' && EN_CURSO.test(norm(textoItem(f.item))) && !EN_CURSO.test(norm(textoItem(e.item))))
          motivos.push({ nivel: 'rojo', tipo: 'titulo', texto: T('control.sin_terminar') });
      }
      motivos.push(...e.hijos.map(h => respaldo(textoItem(h))).filter(Boolean));
      if (modo === 'traducir' && e.hijos.length !== f.hijos.length)
        motivos.push({
          nivel: 'amarillo',
          tipo: 'vinetas',
          texto: T('control.vinetas', { tuyas: f.hijos.length, quedaron: e.hijos.length }),
        });
      alertas.push(...alerta(`${T(`entrada.${e.tipo}`)}: ${rotulo(e)}`, texto, fuente, motivos));
    }
    return alertas;
  }

  // Alertas de lo que no es una entrada: titular, perfil, habilidades, cursos y secciones de más
  function alertasDeSueltos({ nuevo, cvBase, F, N, suCv, mismoIdioma, avisoConOrdenes, revisor, T }) {
    const { revisar, respaldo } = revisor;
    const alertas = [];
    const sumarAlerta = (...a) => alertas.push(...alerta(...a));
    if (nuevo.headline)
      sumarAlerta(
        T('editor.titular'),
        nuevo.headline,
        cvBase.headline,
        revisar(nuevo.headline, { fuente: suCv.toda, numeros: suCv.numeros, titular: true }),
      );
    const cursosFuente = F.sueltos.filter(x => esCursos(x.seccion)).map(x => textoItem(x.item));
    const lineasFuente = cvBase.sections.flatMap(([, its]) => its.map(textoItem));
    let cursos = 0;
    const titulosFuente = raices(cvBase.sections.map(([t]) => t).join(' '));
    for (const { seccion, item } of N.sueltos) {
      const texto = textoItem(item);
      const deSeccion = F.sueltos.filter(x => x.item[0] === item[0]).map(x => textoItem(x.item));
      const cerca = deSeccion.map(t => [parecido(t, texto), t]).sort((a, b) => b[0] - a[0])[0];
      const motivos = revisar(texto, { fuente: suCv.toda, numeros: suCv.numeros, perfil: true });
      if (esCursos(seccion)) {
        cursos++;
        const conocido = mismoIdioma ? lineasFuente.some(t => parecido(t, texto) >= 0.6) : cursos <= cursosFuente.length;
        if (!conocido) motivos.push({ nivel: 'rojo', tipo: 'curso', texto: T('control.curso') });
      } else {
        const flojas = (item[0] === 'p' ? oraciones(texto) : [texto]).map(respaldo).filter(Boolean);
        motivos.push(...flojas);
        if (flojas.length && ![...raices(seccion)].some(x => titulosFuente.has(x)))
          motivos.push({ nivel: 'rojo', tipo: 'seccion', texto: T('control.seccion') });
      }
      sumarAlerta(seccion, texto, cerca && cerca[0] > 0.2 ? cerca[1] : '', motivos);
    }
    // En otro idioma no se pueden comparar las palabras: al menos, que no haya secciones de más
    if (!mismoIdioma && nuevo.sections.length > cvBase.sections.length)
      sumarAlerta(T('control.secciones'), nuevo.sections.map(([t]) => t).join('\n'), cvBase.sections.map(([t]) => t).join('\n'), [
        {
          nivel: avisoConOrdenes ? 'rojo' : 'amarillo',
          tipo: 'seccion',
          texto: T('control.secciones_mas', { tuyas: cvBase.sections.length, quedaron: nuevo.sections.length }),
        },
      ]);
    return { alertas, cursos, cursosFuente: cursosFuente.length };
  }

  // 5) Palabras clave (van a los metadatos del PDF y el DOCX): solo las que están en tu CV y en este
  function palabrasClave({ keywords, nuevo, suCv, terminosEn, textoDeCv }) {
    const textoFinal = textoDeCv(nuevo);
    const finalNorm = norm(textoFinal);
    const claves = String(keywords || '')
      .split(/[,;]/)
      .map(x => x.trim())
      .filter(
        k =>
          k &&
          tienePalabra(finalNorm, k) &&
          (tienePalabra(suCv.norm, k) || terminosEn(k).some(t => suCv.terminos.has(t.nombre))) &&
          !terminosEn(k).some(t => !suCv.terminos.has(t.nombre)),
      );
    for (const t of terminosEn(textoFinal)) if (suCv.terminos.has(t.nombre)) claves.push(t.forma);
    return claves.filter((k, i) => claves.findIndex(x => norm(x) === norm(k)) === i).join(', ');
  }

  // 6) Qué cambió, línea por línea: cada una con la más parecida de tu CV
  function queCambio({ nuevo, cvBase, F, N, pares, mismoIdioma, textoDeCv, T }) {
    const cambios = [];
    // Todas las palabras cuentan, también las cortas: "Go" agregado es un cambio. No cuentan mayúsculas ni signos
    const enteras = s => (norm(s).match(/[a-z0-9#+]+/g) || []).join(' ');
    const igualA = (a, b) => enteras(a) === enteras(b);
    const comparar = (donde, nuevas, fuentes) => {
      const libres = new Set(fuentes);
      nuevas.forEach((x, k) => {
        const texto = textoItem(x);
        const mejor = mismoIdioma
          ? [...libres].map(y => [igualA(textoItem(y), texto) ? 2 : parecido(textoItem(y), texto), y]).sort((a, b) => b[0] - a[0])[0]
          : fuentes[k] && [1, fuentes[k]];
        const par = mejor && (mejor[0] >= 0.35 || x[0] === 'titular') ? mejor[1] : null; // titular hay uno solo
        if (par) libres.delete(par);
        const estado = !par ? 'nueva' : igualA(textoItem(par), texto) ? 'igual' : 'reescrita';
        cambios.push({ donde, estado, tipo: x[0], adaptado: texto, fuente: par ? textoItem(par) : '' });
      });
      return [...libres];
    };
    // Lo que no tiene pareja puede haber quedado adentro de otra línea: tiene que estar casi entero en una sola, y no en el nombre de
    // un trabajo o de un proyecto. Las habilidades se reparten
    // entre varias categorías, así que esas se buscan en todo el CV
    const quedo = raices(textoDeCv(nuevo));
    const lineasNuevas = nuevo.sections.flatMap(([, its]) =>
      its.filter(x => ['b', 'p', 'kv'].includes(x[0])).map(x => raices(textoItem(x))),
    );
    const falta = (donde, restos) => {
      if (mismoIdioma)
        for (const x of restos) {
          const r = [...raices(textoItem(x))];
          const estaEn = linea => r.filter(w => linea.has(w)).length / r.length >= 0.6;
          if (r.length && !(x[0] === 'kv' ? [quedo] : lineasNuevas).some(estaEn))
            cambios.push({ donde, estado: 'omitida', tipo: x[0], adaptado: '', fuente: textoItem(x) });
        }
    };
    if (nuevo.headline) comparar(T('editor.titular'), [['titular', nuevo.headline]], [['p', cvBase.headline || '']]);
    for (const [e, f] of pares) falta(rotulo(e), comparar(rotulo(e), e.hijos, f.hijos));
    // Las habilidades se reagrupan seguido: lo suelto se compara contra todo lo suelto del mismo tipo
    for (const t of ['p', 'kv', 'b']) {
      const fuentes = F.sueltos.filter(x => x.item[0] === t).map(x => x.item);
      let restos = fuentes;
      for (const [titulo] of nuevo.sections) {
        const suyas = N.sueltos.filter(x => x.seccion === titulo && x.item[0] === t).map(x => x.item);
        if (suyas.length) restos = comparar(titulo, suyas, restos);
      }
      falta(T(`suelto.${t}`), restos);
    }
    return cambios;
  }

  // cv: el que devolvió la IA. cvBase y fuenteTexto: el CV fuente. noTengo: lista del bloque NO_TENGO.
  // T: textos en el idioma de la página (scripts/textos.js).
  // oferta: puesto y empresa del aviso, para distinguir "lo sacó del aviso" de "lo inventó".
  // avisoConOrdenes: el aviso traía frases para una IA (texto_oferta.js). Lo dudoso pasa a ser rojo.
  // Devuelve { cv, alertas, corregidos, sacados, omitidos, sospechosos, rojas, amarillas, cambios, mismoIdioma }
  function validarCv({
    cv,
    cvBase,
    fuenteTexto,
    oferta = '',
    noTengo = [],
    lang = 'es',
    langFuente = 'es',
    modo = 'adaptar',
    avisoConOrdenes = false,
    terminosEn,
    textoDeCv,
    T,
  }) {
    const mismoIdioma = lang === langFuente;
    const nuevo = conForma(cv);
    const F = partes(cvBase);
    let N = partes(nuevo);
    const { pares, faltan } = emparejar(F.entradas, N.entradas, mismoIdioma, terminosEn);
    const omitidos = [];

    const sacados = sacarInventadas({ nuevo, entradas: N.entradas, pares, T });
    N = { entradas: N.entradas.filter(e => pares.has(e)), sueltos: N.sueltos };

    // 2) Entradas del CV fuente que no quedaron
    for (const f of faltan) {
      const nivel = f.tipo === 'proj' && modo === 'adaptar' ? 'amarillo' : 'rojo';
      omitidos.push({ nivel, tipo: T(`entrada.${f.tipo}`), texto: rotulo(f) });
    }

    const corregidos = reponerDatos({ pares, mismoIdioma, lang, T });

    const suCv = leerFuente({ cvBase, fuenteTexto, langFuente, terminosEn });
    const revisor = crearRevisor({
      F,
      fuente: suCv,
      oferta,
      noTengo,
      lang,
      langFuente,
      mismoIdioma,
      avisoConOrdenes,
      terminosEn,
      T,
    });
    const alertas = alertasDeEntradas({ pares, mismoIdioma, langFuente, modo, revisor, T });
    const sueltos = alertasDeSueltos({ nuevo, cvBase, F, N, suCv, mismoIdioma, avisoConOrdenes, revisor, T });
    alertas.push(...sueltos.alertas);
    if (modo === 'traducir' && sueltos.cursos < sueltos.cursosFuente)
      omitidos.push({
        nivel: 'rojo',
        tipo: T('entrada.cursos'),
        texto: T('control.cursos', { tuyos: sueltos.cursosFuente, quedaron: sueltos.cursos }),
      });

    nuevo.keywords = palabrasClave({ keywords: cv.keywords, nuevo, suCv, terminosEn, textoDeCv });
    const cambios = queCambio({ nuevo, cvBase, F, N, pares, mismoIdioma, textoDeCv, T });

    alertas.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'rojo' ? -1 : 1));
    const cuantas = nivel => alertas.filter(a => a.nivel === nivel).length + omitidos.filter(a => a.nivel === nivel).length;
    return {
      cv: nuevo,
      alertas,
      corregidos,
      sacados,
      omitidos,
      sospechosos: revisor.sospechosos,
      rojas: cuantas('rojo'),
      amarillas: cuantas('amarillo'),
      cambios,
      mismoIdioma,
    };
  }

  return { validarCv, terminosAjenos };
})();

// assemble.py busca esta línea entera para sacarla al pegar el archivo en los nodos
// prettier-ignore
if (typeof module !== 'undefined') module.exports = { validarCv: o => validarCv({ T: require('./textos_node.js').textosDe('es'), ...o }), terminosAjenos };
