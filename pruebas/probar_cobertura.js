// Prueba scripts/cobertura.js: términos del aviso, sinónimos, falsos positivos y cobertura del CV adaptado.
const { cobertura, terminosEn, textoDeCv, TERMINOS } = require('../scripts/cobertura.js');
let fallas = 0;
const chequear = (desc, ok, detalle = '') => {
  if (!ok) fallas++;
  console.log(`${ok ? 'OK  ' : 'FALLA'} ${desc}${ok ? '' : `  ${detalle}`}`);
};
const nombres = t => terminosEn(t).map(x => x.nombre);

const aviso = `Buscamos Desarrollador .NET Jr. Requisitos: C#, ASP.NET Core, SQL Server, APIs RESTful, Git y metodologías ágiles (Scrum).
Deseable: Docker, Azure y pruebas unitarias. Inglés intermedio. Valoramos experiencia con React o Go.`;
const n = nombres(aviso);
for (const t of [
  'C#',
  '.NET',
  'ASP.NET',
  'SQL Server',
  'SQL',
  'API REST',
  'APIs',
  'Git',
  'Metodologías ágiles',
  'Scrum',
  'Docker',
  'Azure',
  'Pruebas unitarias',
  'Inglés',
  'React',
  'Go',
])
  chequear(`encuentra ${t} en el aviso`, n.includes(t), JSON.stringify(n));

const universia =
  'Integrar nuestro nuevo ERP (Odoo) vía API. Automatizar procesos administrativos. Mantener herramientas internas usando IA (Claude Code y similares). Python y SQL; manejo de APIs REST/JSON.';
for (const t of [
  'ERP',
  'Odoo',
  'Automatización de procesos',
  'Inteligencia artificial',
  'Claude Code',
  'Python',
  'SQL',
  'API REST',
  'JSON',
])
  chequear(`aviso de integraciones: encuentra ${t}`, nombres(universia).includes(t), JSON.stringify(nombres(universia)));
chequear('"ia" dentro de una palabra no es IA', !nombres('La experiencia diaria es importante').includes('Inteligencia artificial'));
chequear('"Claude" solo no es Claude Code', !nombres('Usé Claude para estudiar').includes('Claude Code'));
chequear('JavaScript no cuenta como Java', !nombres('Experiencia en JavaScript').includes('Java'));
chequear('"go" en minúscula no es el lenguaje', !nombres('ready to go live, we go fast').includes('Go'));
chequear('"the rest of the team" no es REST', !nombres('work with the rest of the team').includes('API REST'));
chequear('"react quickly" no es React', !nombres('able to react quickly').includes('React'));
chequear('"solid knowledge" no es SOLID', !nombres('solid knowledge of databases').includes('SOLID'));
chequear('"excel at" no es Excel', !nombres('you will excel at communication').includes('Excel'));
chequear('"código" no contiene Go', !nombres('escribir código limpio').includes('Go'));
chequear('C# al final de una frase', nombres('Programo en C#.').includes('C#'));
chequear('tildes: "Programación Orientada a Objetos"', nombres('Programación Orientada a Objetos').includes('POO'));
chequear('sinónimo en inglés: "unit testing"', nombres('Unit testing with NUnit').includes('Pruebas unitarias'));
chequear('"ágil" suelto no es una metodología', !nombres('Aprendo de forma ágil').includes('Metodologías ágiles'));
chequear('"equipo ágil" sí cuenta', nombres('Trabajé en un equipo ágil').includes('Metodologías ágiles'));
chequear('Scrum no cuenta como metodologías ágiles', !nombres('Trabajé con Scrum').includes('Metodologías ágiles'));
chequear('NUnit no cuenta como pruebas unitarias', !nombres('Usé NUnit').includes('Pruebas unitarias'));
chequear('la forma escrita se conserva', terminosEn('Usé SQL Server 2019').find(x => x.nombre === 'SQL Server').forma === 'SQL Server');
chequear('ningún término repetido en el diccionario', new Set(TERMINOS.map(t => t[0])).size === TERMINOS.length);
chequear('ningún guion largo en el diccionario', !JSON.stringify(TERMINOS).includes('—'));

const fuente = `# Ana Pérez\n## HABILIDADES\n- **Lenguajes:** C#, TypeScript, SQL\n- **Frameworks:** ASP.NET Web Forms, Angular\n- **Bases de datos:** SQL Server\n- **Testing:** NUnit, Selenium, unit tests\n- **Herramientas:** Git, Postman, API REST\n- Inglés B2`;
const c1 = cobertura({ aviso, fuente });
chequear(
  'cobertura del CV fuente: cuenta lo que tenés',
  c1.tenes >= 9 && c1.faltan.includes('Docker') && c1.faltan.includes('Go') && !c1.faltan.includes('C#'),
  JSON.stringify(c1),
);
chequear('sin CV adaptado no hay "quedaron"', c1.quedaron === null && c1.porcentaje === Math.round((100 * c1.tenes) / c1.total));

const cv = {
  headline: 'Desarrollador .NET Jr. | C#, SQL Server',
  keywords: 'Git, Azure',
  sections: [
    [
      'HABILIDADES TÉCNICAS',
      [
        ['kv', 'Lenguajes', 'C#, SQL'],
        ['kv', 'Frameworks', 'ASP.NET Core'],
      ],
    ],
    [
      'EXPERIENCIA',
      [
        ['job', 'Dev', 'Empresa', '01/2025 - Actualidad'],
        ['b', 'APIs RESTful con pruebas unitarias'],
      ],
    ],
  ],
};
const texto = textoDeCv(cv);
chequear('las keywords de metadatos no cuentan como texto', !texto.includes('Azure'));
const c2 = cobertura({ aviso, fuente, adaptado: texto });
chequear('CV adaptado: Git quedó afuera', c2.perdidos.includes('Git') && !c2.perdidos.includes('C#'), JSON.stringify(c2.perdidos));
chequear('el porcentaje es sobre lo que tenés', c2.porcentaje === Math.round((100 * c2.quedaron) / c2.tenes), JSON.stringify(c2));
chequear('aviso sin términos conocidos', cobertura({ aviso: 'Buscamos gente con ganas', fuente }).porcentaje === null);

console.log(fallas ? `\n${fallas} falla(s)` : '\nTodo OK');
process.exit(fallas ? 1 : 0);
