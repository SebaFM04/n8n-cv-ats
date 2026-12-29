// Traducciones: un archivo por idioma en idiomas/ (ver idiomas/README.md). Lo usan la página, los nodos del flujo (/*TEXTOS*/), la demo y las
// pruebas. Lo que falta en un idioma sale en inglés y, si tampoco está, en español. Sin dependencias: corre también dentro de n8n.
const Textos = (() => {
  const RESPALDO = ['en', 'es'];
  const escapar = s =>
    String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const tiene = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k) && typeof o[k] === 'string' && o[k] !== '';
  const plural = (idioma, n) => {
    try {
      return new Intl.PluralRules(idioma).select(Number(n));
    } catch {
      return Number(n) === 1 ? 'one' : 'other';
    }
  };

  // catalogos: { es: {...}, en: {...} }. Devuelve T(clave, datos): texto común. T.html(clave, datos): lo mismo para poner en la página
  function crear(catalogos, idioma) {
    const orden = [...new Set([idioma, ...RESPALDO])].filter(i => Object.prototype.hasOwnProperty.call(catalogos, i));
    // Con "n" en los datos y claves terminadas en #one, #other, etc. se elige el singular o el plural de ese idioma
    const buscar = (clave, datos) => {
      for (const i of orden) {
        const c = catalogos[i];
        if (datos && 'n' in datos) for (const k of [`${clave}#${plural(i, datos.n)}`, `${clave}#other`]) if (tiene(c, k)) return c[k];
        if (tiene(c, clave)) return c[clave];
      }
      return clave;
    };
    const completar = (texto, datos, f) =>
      texto.replace(/\{(\w+)\}/g, (m, k) => (datos && Object.prototype.hasOwnProperty.call(datos, k) ? f(datos[k]) : m));
    const T = (clave, datos) => completar(buscar(clave, datos), datos, v => String(v ?? ''));
    // Una traducción la puede escribir cualquiera: nunca se toma como HTML. Solo valen **negrita** y [enlaces](#seccion) de esta página
    T.html = (clave, datos) =>
      completar(
        escapar(buscar(clave, datos))
          .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
          .replace(/\[([^\]]+)\]\(#([\w-]+)\)/g, '<a href="#$2">$1</a>'),
        datos,
        escapar,
      );
    T.idioma = orden[0] || 'es';
    return T;
  }

  // Primer idioma disponible de una lista de preferencias (["pt-BR", "es"]). Si no hay ninguno, inglés
  function elegir(preferidos, disponibles) {
    for (const p of preferidos) {
      const exacto = disponibles.find(d => d.toLowerCase() === String(p).toLowerCase());
      const base = String(p).toLowerCase().split('-')[0];
      const igual =
        exacto || disponibles.find(d => d.toLowerCase() === base) || disponibles.find(d => d.toLowerCase().split('-')[0] === base);
      if (igual) return igual;
    }
    return disponibles.includes('en') ? 'en' : disponibles[0];
  }
  return { crear, elegir };
})();
// assemble.py busca esta línea entera para sacarla al pegar el archivo en los nodos
// prettier-ignore
if (typeof module !== 'undefined') module.exports = Textos;
