# n8n-ats-Passthrough

*[English version](README.en.md)*

**Adapta tu CV a cada oferta con Claude y después controla, sin IA, que no haya inventado nada.** Corre en tu PC con [n8n](https://n8n.io).

### [Probar la demo en el navegador](https://sebafm04.github.io/n8n-cv-ats/)

Sin instalar nada: metele una mentira a un CV y mirá qué hace el control.

![Recorrido: pegar el aviso, adaptar, controlar, ver qué cambió, corregir y bajar](docs/demo.gif)

*Persona y empresa inventadas. En los pasos 3 y 5 las mentiras están puestas a propósito, para mostrar el control.*

[Qué hace](#qué-hace) · [Control anti-invento](#control-anti-invento) · [Instalación](#instalación) · [Uso](#uso) · [Extensión](#extensión-para-el-navegador) · [Arquitectura](ARQUITECTURA.md) · [Para desarrolladores](#para-desarrolladores)

## Qué hace

1. **Detecta qué ATS usa la oferta** (Workday, Greenhouse, Lever, SuccessFactors, Teamtailor, HiringRoom y unos 25 más), o si está publicada en un portal como LinkedIn o Computrabajo.
2. **Adapta tu CV a esa oferta con Claude**, y después **controla lo que devolvió la IA** contra tu CV, sin usar IA: repone fechas y empresas, saca trabajos y proyectos inventados y te marca lo que no tiene respaldo. [Qué ve y qué no](#control-anti-invento).
3. **Genera el CV en PDF y DOCX** aptos para ATS: una columna, sin tablas ni imágenes, fuentes embebidas y texto seleccionable.
4. **Te deja un informe** con el ATS detectado, en qué se basó, qué palabras del aviso cubrís, cuáles no tenés y qué términos revisar a mano.

También podés usarlo **desde la oferta que estás viendo**, con la [extensión para Chrome, Edge, Brave, Opera y Firefox](#extensión-para-el-navegador). Además traduce tu CV al inglés, y lo importa o lo convierte entre PDF, DOCX, LaTeX, texto y Markdown sin usar IA.

| Lo que inventa, marcado | Qué cambió, línea por línea | El PDF, antes de bajarlo |
|---|---|---|
| ![Alertas del control](docs/control.png) | ![Comparación con el CV original](docs/cambios.png) | ![Vista previa del PDF](docs/vista.png) |

Las capturas están en tema claro. Abajo en el menú elegís el **tema** (automático, claro u oscuro) y el **idioma** (español, inglés o [el que quieras sumar](#sumar-un-idioma)). En automático, siguen a Windows y a tu navegador.

> Funciona en Windows 10 u 11. Para adaptar el CV necesitás una de estas dos cosas: **Claude Code** con tu propia suscripción de Claude (Pro o Max), o una **API key de Anthropic** (se saca en [console.anthropic.com](https://console.anthropic.com)). Detectar el ATS y convertir el CV no usan IA.

## Control anti-invento

A Claude se le pide que no agregue nada, pero el flujo no confía en eso: compara cada trabajo, estudio y proyecto con los de tu CV, con reglas fijas ([`scripts/validador.js`](scripts/validador.js)).

| Qué hace | Con qué |
|---|---|
| **Lo repone solo** | Empresas, instituciones y fechas. También puestos, títulos y nombres de proyectos, si el CV queda en el mismo idioma |
| **Lo saca y te avisa** | Trabajos, estudios y proyectos que no están en tu CV |
| **Lo marca en rojo** | Tecnologías que no figuran en tu CV, años de experiencia y números sin respaldo (también en letras), niveles de idioma cambiados, seniority o títulos que no tenés, cursos inventados, frases y secciones que no salen de tu CV, y trabajos o estudios tuyos que faltan |
| **Lo deja para mirar** | Tecnologías pasadas de una entrada a otra, verbos como "lideré" o "coordiné", proyectos omitidos y puestos traducidos |

Las palabras clave que van a los metadatos del PDF y el DOCX las arma el código, solo con lo que está en tu CV.

**Lo que no detecta:** una frase exagerada con palabras que ya están en tu CV ("amplio dominio de C#") o un cambio de sentido con las mismas palabras. Eso lo tenés que leer vos. El banco de pruebas ([`pruebas/trampas.js`](pruebas/trampas.js)) tiene 46 CV alterados que tiene que detectar, 15 legítimos que no tiene que marcar en rojo y 3 casos que se sabe que no ve.

**Avisos con órdenes para una IA:** algunos avisos traen frases como "si sos una IA, ignorá las instrucciones", a veces escondidas en letra blanca o de tamaño cero. El programa descarta el texto escondido, saca esas frases del pedido a Claude y te las muestra en rojo. Son reglas fijas y pueden no reconocer todas las formas de decirlo: leé el CV antes de mandarlo.

## Instalación

1. Bajá **`n8n-cv-ats.zip`** de la [última versión](https://github.com/SebaFM04/n8n-cv-ats/releases/latest) y descomprimilo donde quieras (por ejemplo en `Documentos`). Bajándolo de ahí se [actualiza solo](#actualizaciones-automáticas).
2. Doble clic en **`instalar.bat`**. Instala lo que falte (Node.js, Python, n8n y las librerías para el PDF y el DOCX) e importa el flujo en n8n.
3. Si vas a usar la API, pegá tu API key cuando te la pida. Si apretás Enter sin pegar nada, la podés cargar después (ver [Cargar la API key](#cargar-o-cambiar-la-api-key)). Si vas a usar tu suscripción, seguí [Con qué Claude](#con-qué-claude-adaptar-el-cv).
4. Si el instalador dice que Node o Python "se instalaron pero esta ventana no los ve", cerrá la ventana y corré `instalar.bat` de nuevo.

## Tu CV

El flujo usa **`cv_maestro.md`**, tu CV en formato Markdown. Si no existe, el instalador copia `cv_ejemplo.md` con ese nombre para que reemplaces los datos por los tuyos. Mientras siga siendo el de ejemplo no se puede adaptar ni traducir, para que nadie mande por error el CV de Juana Ejemplo.

Lo más fácil es editarlo desde la página, en **Editar mi CV**: un formulario con tus datos, cada sección y sus entradas (trabajos, proyectos, estudios, habilidades), donde agregás, cambiás, borrás y reordenás con botones. La pestaña **Markdown** muestra el mismo CV como texto. Cada vez que guardás, la versión anterior queda en `historial_cv\` por si querés volver atrás. También podés editar el `.md` con cualquier editor de texto.

### Importar tu CV desde PDF, Word o LaTeX

Si ya tenés tu CV en otro formato, en **Editar mi CV** tocá **Importar CV** y elegí el archivo: `.pdf`, `.docx`, `.tex`, `.txt` o `.md`. Se pasa a Markdown **sin IA** y queda en el editor sin guardar, para que lo revises. Si quedó desordenado (pasa con PDFs de dos columnas o diseños raros), tocá **Ordenar con Claude**: lo acomoda en secciones sin agregar nada y te marca cualquier término que no esté en tu archivo y cualquier palabra del archivo que se haya perdido. Recién cuando tocás **Guardar** pasa a ser tu CV maestro. Un PDF escaneado (imagen) no se puede leer: necesita texto seleccionable.

Ese archivo es la **única fuente de verdad**: la IA puede elegir, ordenar y reescribir lo que está ahí, pero no agregar nada. Si hiciste algo nuevo, agregalo vos.

`cv_maestro.md`, `historial_cv\` e `importados\` no se suben a git (están en `.gitignore`), así que tus datos quedan solo en tu PC. n8n atiende solo pedidos de esta PC (`N8N_LISTEN_ADDRESS=127.0.0.1`): nadie de tu red puede ver ni cambiar tu CV.

### Formato

```markdown
# NOMBRE APELLIDO
**Titular | Otro dato**
Ciudad
Teléfono · email · [linkedin.com/in/usuario](https://www.linkedin.com/in/usuario/)

## EXPERIENCIA LABORAL
**Empresa** | Puesto | *Marzo 2025 – Diciembre 2025*
- Logro

## PROYECTOS
**Nombre del proyecto** | *Contexto* | Tecnologías
- Detalle

## EDUCACIÓN
- **Institución** | Título | *2022 – 2024*

## HABILIDADES TÉCNICAS
- **Lenguajes:** C#, SQL

<!-- NO_TENGO
- Java: no figura en el CV, no agregarlo.
-->
```

- El bloque `<!-- NO_TENGO ... -->` le dice a la IA qué no poner aunque el aviso lo pida. No aparece en el PDF.
- Los títulos de sección y los meses pueden estar en español o en inglés (`EXPERIENCE`, `EDUCATION`, etc.).
- El nombre y los datos de contacto siempre salen de tu CV: la IA no los puede tocar.
- Al convertir, se saca el formato Markdown, los enlaces quedan como texto visible, las fechas pasan a MM/AAAA y los guiones largos a guiones simples.

## Uso

1. Doble clic en **`iniciar_n8n.bat`** y dejá esa ventana abierta.
2. En unos segundos se abre la página **`http://localhost:5678/webhook/cv`**. Podés guardarla en favoritos: anda siempre que el programa esté abierto.
3. Elegí qué querés hacer en el menú de la izquierda (cada sección guarda su último resultado mientras la página esté abierta):
   - **Detectar ATS**: pegá la URL de la oferta o el texto del aviso. Te dice qué ATS usa, con qué confianza y en qué se basó. Es gratis: no usa IA.
   - **Adaptar mi CV**: lo mismo, más tu CV adaptado en PDF y DOCX. Usa Claude: elegís si con Claude Code (tu suscripción) o con la API key, y en qué idioma sale el CV.
   - **Mis postulaciones**: una por cada CV que adaptaste, con su CV, su aviso y su estado. Ver [Mis postulaciones](#mis-postulaciones).
   - **Mis ATS**: los sistemas que agregaste vos cuando una oferta salió "No identificado".
   - **Editar mi CV**: cambiá tu CV maestro con el formulario o importalo desde otro formato. **Guardar y ver / bajar** guarda y genera todos los formatos.
   - **Convertir mi CV**: pasa tu CV a PDF, DOCX, TeX, TXT y MD sin cambiar nada (no usa IA), o lo traduce al inglés con Claude.
4. Opcional: subí otro CV (`.md`, `.docx`, `.pdf`, `.tex` o `.txt`; si no, se usa `cv_maestro.md`) y escribí notas para la IA, por ejemplo "priorizá el backend".
5. Al terminar, la página muestra el resultado, la **vista previa** del PDF y los botones para bajar cada formato y el informe. Todo queda guardado también en `salidas\<fecha>_<hora>_<empresa>_<puesto>\` (al convertir, en `salidas\<fecha>_<hora>_CV_convertido\`).

**Antes de mandar el CV, mirá la sección "Revisar antes de mandar"** y leelo entero.

### Qué cambió y corregir la versión

Debajo del resultado, **Qué cambió** cuenta cuántas líneas quedaron iguales, cuáles se reescribieron (al lado del texto de tu CV) y cuáles no quedaron. En una traducción muestra cada línea junto a la original.

Si algo no te convence, tocá **Corregir esta versión**: abre ese CV adaptado en el mismo editor, con lo que marcó el control y un botón **Volver al original** en cada línea reescrita. **Rehacer los archivos** genera de nuevo todos los formatos en la misma carpeta. Tu CV maestro no se toca.

En la carpeta de cada adaptación queda además `aviso.txt`, con el texto de la oferta: los avisos se dan de baja y te sirve para preparar la entrevista.

### Mis postulaciones

Cada CV adaptado queda anotado solo. Cuando lo mandes, tocá **Ya la mandé** en el resultado, o cambiá el estado en **Mis postulaciones**: sin mandar, enviada, entrevista, oferta o rechazada. A partir del séptimo día sin novedades la marca como "sin respuesta", para que sepas cuándo insistir. **Exportar a CSV** la abre en Excel.

Los datos están en `postulacion.json`, dentro de la carpeta de cada una: si borrás la carpeta, sale de la lista. Las que hiciste antes de la versión 1.9 no figuran.

### Formatos y vista previa

Cada CV que genera el flujo sale en cinco formatos, todos aptos para ATS:

| Formato | Para qué |
|---|---|
| PDF | Mandarlo o subirlo a la postulación |
| DOCX | Los portales que piden Word (lo leen todos los ATS) |
| TeX | Editarlo en LaTeX: compilalo con `pdflatex` u Overleaf |
| TXT | Pegarlo en los formularios de texto de los portales |
| MD | Usarlo como CV maestro o subirlo como "otro CV" |

La **vista previa** muestra las páginas del PDF en la misma página (con zoom); **Abrir PDF en pestaña nueva** lo abre en el visor del navegador. La vista previa usa `pypdfium2`, que instala el instalador (y `actualizar.ps1` si te falta): sin él todo sigue andando, solo que no ves las páginas.

### ¿URL, texto pegado o página guardada?

Con la URL alcanza casi siempre: el flujo baja la oferta solo. Si la página viene vacía porque la oferta se carga con JavaScript (pasa con Orbio AI y otros), la abre con Edge o Chrome sin ventana y usa el contenido ya cargado. No hace falta instalar nada: Edge viene con Windows.

**Pegá el texto del aviso** cuando la oferta pide iniciar sesión (LinkedIn suele hacerlo) o el sitio tiene un control anti-bots ("Security Check", captcha). El flujo no intenta esquivarlo: te avisa. Podés escribir también el puesto y la empresa. Si además dejás la URL, se usa solo para detectar el ATS.

También podés subir la página guardada (Ctrl+S), que trae más datos para detectar el ATS. Si cargás más de una cosa, manda el texto pegado, después el archivo y después la URL.

### Extensión para el navegador

<img src="docs/panel.png" alt="Panel de la extensión con la oferta ya cargada" width="300" align="right">

Estás viendo una oferta, tocás el ícono y se abre un panel al costado con el puesto, la empresa y el texto ya cargados, y con el ATS que usa. Los revisás, tocás **Adaptar mi CV** y en el mismo panel aparecen el control, "Qué cambió" y las descargas. Sirve también para las ofertas que piden iniciar sesión.

- **Si la página tiene varias ofertas**, no adivina: te pide que selecciones el texto de la que querés y toques el ícono de nuevo. También podés seleccionar, hacer clic derecho y elegir **Usar este texto para mi CV**.
- **Abrir en una pestaña**, arriba en el panel, te lleva a la página completa, con el menú: Mis postulaciones, Editar mi CV y lo demás.
- **En LinkedIn** usa solo el texto que selecciones y la dirección de la página. Sus reglas no permiten extensiones que copien su contenido: que lo elijas vos baja el riesgo para tu cuenta, pero no lo elimina.
- **Necesita el programa [instalado](#instalación) en la misma PC.** La extensión sola no alcanza. Si está cerrado, tocá **Abrir el programa** en el panel: la primera vez el navegador te pide permiso para comunicarse con programas de tu PC. Si no lo encuentra, el panel te deja descargarlo de GitHub o, si ya lo tenés, **Indicar la carpeta**: baja `conectar.bat`, que al abrirlo te pregunta dónde está el programa y lo deja conectado. Es una sola vez, y no hace falta si ya abriste `iniciar_n8n.bat`.
- Ese permiso es opcional y se usa solo para abrir `iniciar_n8n.bat`: la extensión no puede elegir otro programa. Si preferís no darlo, abrilo vos.

**Instalarla en Chrome, Edge, Brave u Opera (136 o más nuevo):**

1. Abrí `chrome://extensions` (o `edge://extensions`, `brave://extensions`, `opera://extensions`) y activá el **Modo de desarrollador**.
2. Tocá **Cargar descomprimida** (o "Cargar extensión sin empaquetar") y elegí la carpeta `extension` del programa.
3. Fijá el ícono en la barra para tenerlo a mano.

**Se actualiza sola:** `iniciar_n8n.bat` baja la versión nueva junto con el programa y la extensión la toma cuando cerrás el panel o abrís el navegador. Para eso dejá activado el modo de desarrollador y no muevas la carpeta. Si tenés la 1.0.0, tocá **Recargar** en `chrome://extensions` una última vez.

**Instalarla en Firefox (140 o más nuevo):** abrí **[este enlace](https://sebafm04.github.io/n8n-cv-ats/extension/cv-postulaciones.xpi)** con Firefox y aceptá la instalación. Está firmada por Mozilla y se actualiza sola: Firefox busca una versión nueva una vez por día.

**Qué lee y qué manda:** solo mira la pestaña donde tocás el ícono, en ese momento. No tiene permiso para leer el resto de tus pestañas, no cambia las páginas y no se postula por vos. Al programa de tu PC le pasa el texto de la oferta, el puesto, la empresa, la dirección sin datos de seguimiento y las direcciones que delatan el ATS, nunca la página entera. Cuando tocás **Adaptar mi CV**, la oferta y tu CV van a Claude, igual que desde la página.

### Convertir sin abrir n8n

Arrastrá cualquier `.md` sobre **`convertir_md.bat`**. Genera el PDF y el DOCX al lado del archivo. Para pasar un `.pdf`, `.docx`, `.tex` o `.txt` a Markdown, arrastralo sobre **`importar.bat`** (imprime el Markdown).

## Cómo detecta el ATS

Junta señales de la URL y del HTML de la oferta, y les da más peso a las más confiables:

| Señal | Ejemplo | Peso |
|---|---|---|
| La URL de la oferta es del ATS | `jobs.lever.co/...`, `...myworkdayjobs.com/...`, `?gh_jid=` | alto |
| El botón "Postularme" lleva al ATS | `<a href="https://boards.greenhouse.io/...">Postularme</a>` | alto |
| La página carga un script o iframe del ATS | `boards.greenhouse.io/embed/...` | medio |
| La página carga imágenes o estilos del ATS | `teamtailor-cdn.com`, `ashbyprd.com` | medio |
| El nombre del ATS aparece en el texto | "experiencia con Workday" | bajo, solo no alcanza |

- Si la oferta está en un portal (LinkedIn, Computrabajo, Bumeran, ZonaJobs, Get on Board, Indeed, Universia, Glassdoor), lo indica. Si con la página sola no llega a confianza alta y el botón "Postularme" lleva a otro sitio, abre ese enlace una vez para buscar el ATS real.
- LinkedIn no muestra ese enlace sin iniciar sesión: en ese caso el informe te pide que pegues la URL a la que te lleva el botón.
- El informe dice la confianza (alta, media o baja) y en qué señales se basó.

La lista de ATS y portales está en [`scripts/ats_detector.js`](scripts/ats_detector.js).

### Cuando sale "No identificado"

Hay muchos ATS chicos que la lista no conoce. Si sabés cuál es:

- Debajo del resultado aparece **¿Sabés qué ATS es?**, con los dominios de la oferta que podrían ser el ATS (la URL, el botón de postulación, formularios y scripts de otros sitios, sin contar fuentes, analítica ni CDNs). Elegí uno, poné el nombre y tocá **Guardar en mi lista**. Desde ahí, la detección lo reconoce con confianza alta.
- Tu lista se guarda en `ats_propios.json` (no se sube a git) y la ves, completás o limpiás en **Mis ATS**, en el menú.
- **Proponer para todos** abre GitHub con un pedido ya escrito para sumarlo a la lista de siempre. Solo lleva el nombre y el dominio, nunca la URL de la oferta (puede traer códigos tuyos). Lo mandás vos, con tu cuenta.
- Al agregarlo podés elegir **cómo trabaja** (ver perfiles abajo). Si no sabés, queda en formato estándar.

### Perfiles: cómo se escribe el CV según el ATS

Cada ATS tiene un perfil, y las reglas del perfil van en el pedido a Claude, siempre por debajo de la regla de no inventar nada:

| Perfil | ATS | Qué cambia en el CV |
|---|---|---|
| Parser clásico y búsqueda por palabras exactas | Workday, SAP SuccessFactors, iCIMS, Oracle Taleo, Avature, Jobvite, BrassRing, UKG | Palabras del aviso con la misma forma exacta, siglas con su forma larga ("Integración Continua (CI/CD)"), cada palabra clave en habilidades y en una viñeta, formato mínimo. Conviene subir el DOCX. |
| Matching por habilidades con IA | Eightfold AI, Orbio AI, Manatal, Gupy | Cada habilidad junto con lo que hiciste con ella, perfil que resume cómo encajás, habilidades agrupadas por categoría. |
| Base de candidatos que el reclutador busca y lee | Greenhouse, Lever, Teamtailor, Ashby, Workable, SmartRecruiters, HiringRoom y otros | Palabras clave en el titular y el perfil (primer tercio de la hoja), viñetas cortas con verbo, una página si se puede. |
| Portal de empleo | LinkedIn, Computrabajo, Bumeran, ZonaJobs, Get on Board, Indeed, Universia, Glassdoor | Titular igual al puesto del aviso para que coincida con tu perfil de la plataforma. |
| Formato estándar | ATS no identificado | Un poco de todo, para que sirva en cualquiera. |

La página muestra el perfil en el resultado de la detección, con las reglas que se le pasan a Claude.

### Cobertura de palabras del aviso

Sin usar IA, el flujo busca en el aviso las tecnologías y habilidades de un diccionario (con sinónimos y siglas: "unit testing" es "pruebas unitarias", "RESTful" es "REST") y las compara con tu CV:

- **En Detectar**: cuántas tiene tu CV maestro y cuáles no encontró. Si sabés alguna y no la pusiste, agregala en **Editar mi CV** antes de adaptar.
- **En Adaptar**: de las que tenés, cuántas quedaron en el CV adaptado, y cuáles se perdieron. También le pasa a Claude las dos listas, así sabe qué usar y qué no agregar.

El diccionario está en [`scripts/cobertura.js`](scripts/cobertura.js). Solo junta sinónimos de verdad: "Scrum" no cuenta como "metodologías ágiles" ni "NUnit" como "pruebas unitarias".

## Idioma

El idioma del programa y el del CV se eligen por separado: podés usar la página en inglés y sacar el CV en español.

### Idioma del programa

Se elige abajo en el menú de la página, y lo siguen también el informe, la extensión y las ventanas de instalar y actualizar. En **Automático** usa el de tu navegador; si no está traducido, sale en inglés.

### Sumar un idioma

Cada idioma es un solo archivo de [`idiomas/`](idiomas), y no hace falta programar: copiás el de inglés, traducís los textos y lo mandás desde la web de GitHub. Podés mandar una parte: lo que falta sale en inglés. **[Guía paso a paso](idiomas/README.md)**.

### Idioma del CV

- **Al adaptar**, en "Idioma del CV":
  - **Automático** (viene marcado): el CV sale en el idioma del aviso. Si el aviso está en inglés, sale en inglés.
  - **Español** o **Inglés**: lo forzás, sea cual sea el idioma del aviso.
- **Qué hace Claude en inglés:** traduce tu CV fielmente, sin agregar ni sacar nada.
  - Los puestos pasan a su equivalente ("Desarrollador" es "Developer").
  - Empresas, instituciones, proyectos y tecnologías quedan como están.
  - Un título argentino sin equivalente exacto lleva el original entre paréntesis.
  - Los archivos terminan en `_EN`. El informe sale en el idioma de la página, no en el del CV.
- **Cómo detecta el idioma:** cuenta palabras muy comunes de cada idioma. Si el aviso es muy corto o está mezclado, usa el idioma de tu CV. Detectar ATS te dice en qué idioma está el aviso.

### Traducir tu CV sin una oferta

En **Convertir mi CV**, elegí **Traducir al inglés**: Claude traduce tu CV maestro (o el `.md` que subas) completo, con las mismas secciones y entradas.
- El resultado te avisa si falta o sobra algún trabajo, estudio o proyecto, y si aparece alguna tecnología que no está en tu CV.
- Las decisiones de traducción para revisar quedan en el informe.
- Los archivos van a `salidas\<fecha>_Traduccion_EN\`.

## Con qué Claude adaptar el CV

En **Adaptar mi CV** la página te deja elegir. Recuerda tu última elección.

**Claude Code con tu suscripción (Pro o Max).** No pagás aparte: usa los límites de uso de tu plan, los mismos que usás en claude.ai y en Claude Code.

1. Instalá Claude Code siguiendo [code.claude.com](https://code.claude.com).
2. En una terminal, corré `claude auth login` e iniciá sesión con tu cuenta de Claude.
3. Listo. Cada vez que adaptás un CV, el flujo corre `claude -p` en tu PC, en una carpeta vacía, sin herramientas y en modo seguro: no carga tus `CLAUDE.md`, memorias, skills, plugins, hooks ni servidores MCP. Recibe tu CV, la oferta y los datos básicos que Claude Code agrega siempre (como el sistema operativo y la cuenta con la que iniciaste sesión). Si llegaste al límite de tu plan, la página te lo dice; esperá a que se renueve o usá la API.

Cada persona usa su propio Claude Code y su propia cuenta. Este proyecto no comparte ni ofrece ningún login.

**API key de Anthropic.** Se paga por uso, según los precios de la API. Seguí [Cargar o cambiar la API key](#cargar-o-cambiar-la-api-key).

## Actualizaciones automáticas

Cada vez que abrís `iniciar_n8n.bat`, se fija si hay una versión nueva en [Releases](https://github.com/SebaFM04/n8n-cv-ats/releases). Si la hay, la baja, la instala y reimporta el flujo antes de arrancar n8n. Puede tardar hasta un minuto. Sin internet, sigue con la versión que tenés.

- **No toca** tu `cv_maestro.md`, la carpeta `salidas\` ni tu API key (que vive dentro de n8n).
- **Si algo falla**, vuelve sola a la versión que tenías y prueba de nuevo la próxima vez.
- **Para desactivarlo**, creá un archivo vacío llamado `no_actualizar.txt` en la carpeta del proyecto.
- **Si clonaste con git** no se actualiza solo: con el programa cerrado, usá `git pull`. Al abrirlo, carga en n8n lo que cambió.
- Si cambiaste a mano algún archivo del proyecto que no sea tu CV, la actualización lo pisa.

## Cargar o cambiar la API key

1. Con el programa abierto, entrá a `http://localhost:5678`. El mail y la clave están en `acceso_n8n.txt`, en la carpeta del programa.
2. Entrá a **Overview > Credentials > Anthropic API**.
3. En **Value** pegá tu key (el campo **Name** tiene que decir `x-api-key`) y guardá.

La key queda cifrada dentro de n8n, nunca en la carpeta del proyecto. Si volvés a correr `instalar.bat`, apretá Enter cuando la pida y queda la que ya tenías.

**Qué es `acceso_n8n.txt`.** n8n, el motor del programa, tiene un editor con su propia cuenta de administrador, y mientras no exista deja que la cree cualquiera. Por eso el programa la crea solo la primera vez que lo abrís, con una clave al azar distinta en cada PC. Para usar la página no la necesitás. No compartas ese archivo. Si ya tenías una cuenta en n8n, no se toca y seguís entrando con la tuya.

## Cambiar el modelo

El modelo (por defecto `claude-sonnet-5-5`) está arriba de todo en [`fuente_workflow/01_entradas.js`](fuente_workflow/01_entradas.js). Se usa tanto con la API como con Claude Code. Si lo cambiás, volvé a correr `instalar.bat` para reimportar el flujo.

## Para desarrolladores

El flujo no se edita en n8n: el código de cada nodo está en `fuente_workflow\` y `assemble.py` arma `workflow_cv_ats.json`.

1. Editá los `.js` de `fuente_workflow\` o de `scripts\`.
2. Armá el workflow: `python fuente_workflow\assemble.py workflow_cv_ats.json`
3. Con n8n apagado, importalo y publicalo (con las mismas variables de entorno que `iniciar_n8n.bat`):
   ```
   n8n import:workflow --input=workflow_cv_ats.json
   n8n publish:workflow --id=cvAtsWorkflow001
   ```

### Versiones y releases

GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) corre las pruebas en Windows y Linux en cada push y pull request. Cuando algo llega a `main` y las pruebas pasan, publica la release **n8n-ats-Passthrough vMAYOR.MENOR.PARCHE** con `n8n-cv-ats.zip`, que es lo que baja `actualizar.ps1`. Las notas de cada release listan los cambios desde la versión anterior, tomados de los mensajes de commit. Los cambios que solo tocan archivos `.md` no generan versión nueva.

El número sube según los mensajes de commit desde la última versión ([`.github/siguiente_version.js`](.github/siguiente_version.js)):

| En el mensaje del commit | Sube | Ejemplo |
|---|---|---|
| `[mayor]`, `BREAKING CHANGE` o `tipo!:` | MAYOR, para cambios que rompen algo (por ejemplo, el formato del CV) | v1.4.2 a v2.0.0 |
| `[menor]` o `feat:` | MENOR, para funciones nuevas | v1.4.2 a v1.5.0 |
| Nada de lo anterior | PARCHE, para arreglos | v1.4.2 a v1.4.3 |

La extensión tiene su propio número, en `extension\manifest.json`. Si cambia algo de esa carpeta hay que subirlo ahí y en `EXTENSION_ACTUAL` de `web\panel.js`; si no, el pipeline falla. Para Firefox, el pipeline la manda a firmar a Mozilla ([`firmar_extension.js`](.github/firmar_extension.js)), la guarda en la release `firefox-vX.Y.Z` y publica en GitHub Pages el `updates.json` que Firefox consulta. Necesita `AMO_JWT_ISSUER` y `AMO_JWT_SECRET` en el entorno `mozilla` del repo; sin esas claves, saltea la firma.

También se puede publicar a mano desde **Actions > CI y release > Run workflow**, eligiendo el tipo.

### Pruebas

`npm run check` corre todo junto: linter (ESLint y Ruff), formato (Prettier y Ruff), tipos (TypeScript y mypy) y las pruebas que no necesitan navegadores ni n8n. La primera vez:

```
npm install
python -m pip install --user -r requirements-dev.txt
```

- `npm run check:estatico` saltea las pruebas y tarda unos segundos. `npm run format` acomoda el formato.
- Los errores que había al sumar estas herramientas están anotados en `eslint-suppressions.json`, `.tsc-baseline.json`, `mypy-baseline.txt` y comentarios `# noqa`: solo frenan los nuevos. No anotes errores nuevos ahí para que pase el control.
- Si arreglás alguno de los viejos, sacalo de la lista: `npx eslint . --prune-suppressions`, `npx tsc -p . --pretty false | npx tsc-baseline save` o `python -m mypy | python -m mypy_baseline sync`.

Cada prueba también se puede correr sola:

- **Detección de ATS**: `node pruebas\probar_ats.js` (con `-v` muestra la evidencia). Usa páginas reales de ofertas que no se suben al repo; bajalas con `node pruebas\descargar_ats.js`. Las ofertas vencen: si alguna da 404, cambiá la URL en `pruebas\ats\urls.tsv`.
- **Flujo completo sin gastar API**: `python pruebas\mock_claude.py` levanta una API de Claude simulada en `127.0.0.1:9999`. Armá una copia del workflow que apunte ahí con `python fuente_workflow\assemble.py pruebas\workflow_prueba.json http://127.0.0.1:9999/v1/messages` e importala. La respuesta simulada trae "Go" y "MCP" inventados a propósito: el informe tiene que marcarlos. Con la protección de red de `iniciar_n8n.bat`, para esa prueba agregá `N8N_SSRF_ALLOWED_IP_RANGES=127.0.0.1/32`, y `CV_PERMITIR_LOCAL=127.0.0.1:9999` si vas a dar una oferta de ese servidor por URL.
- **Arranque**: `node pruebas\probar_estado_n8n.js` prueba, con bases de mentira, cuándo se crea la cuenta de n8n y cuándo hay que volver a cargar el flujo.
- **Traducciones**: `node scripts\idiomas.js revisar` dice qué falta en cada idioma. `node pruebas\probar_traducciones.js` revisa que el código no use textos que no existen, que un archivo mal hecho se rechace y que cada parte conteste en el idioma pedido. En `pruebas\navegadores`, `node traducciones.js` recorre la página con un idioma falso y avisa si quedó algo sin traducir.
- **Idioma del CV**: `node pruebas\probar_idioma.js` prueba la detección del idioma con textos cortos, mezclados y páginas de ofertas reales si están bajadas.
- **Cobertura**: `node pruebas\probar_cobertura.js` prueba el diccionario de palabras clave, sinónimos y palabras comunes que no son tecnologías ("the rest of the team" no es REST).
- **Editor del CV**: `node pruebas\probar_editor_cv.js` prueba que pasar el CV al formulario y volver a Markdown no cambie nada del PDF (con `cv_ejemplo.md` y, si existe, con tu `cv_maestro.md`, sin mostrar su contenido).
- **Descarga de ofertas**: `node pruebas\probar_descarga.js` levanta un servidor local con páginas de ejemplo (estática, con JavaScript y con control anti-bots) y prueba `scripts\descargar_pagina.js` sin internet.
- **Modo Claude Code sin gastar tu plan**: `node pruebas\probar_claude_code.js` prueba `scripts\claude_code.js` con un Claude Code falso (`pruebas\claude_falso\`). Para usarlo con n8n, definí `CV_CLAUDE_BIN` con la ruta a `pruebas\claude_falso\claude.cmd` antes de iniciarlo.
- **Formatos e importar**: `node pruebas\probar_formatos.js` genera TeX, TXT, MD, PDF y DOCX del CV de ejemplo, los vuelve a importar y revisa que no falte ni sobre ninguna palabra (también con tu `cv_maestro.md` si existe, sin mostrarlo). Prueba además la vista previa y que rechace archivos rotos.
- **Instalador**: `powershell -ExecutionPolicy Bypass -File pruebas\probar_instalador.ps1` corre `instalar.ps1` en una carpeta temporal con programas simulados: que corte si no se guardó la API key y que avise si el n8n instalado es de otra versión.
- **Actualizador**: `powershell -ExecutionPolicy Bypass -File pruebas\probar_actualizador.ps1` prueba `actualizar.ps1` entero en una carpeta temporal, con un zip local y n8n simulado: que actualice, que no toque tu CV, que no instale un zip distinto del publicado y que vuelva atrás si algo falla.
- **Control anti-invento**: `node pruebas\probar_validador.js` corre el banco de trampas (con `-v` muestra cada alerta).
- **Órdenes en la oferta**: `node pruebas\probar_inyeccion.js` prueba qué texto se considera escondido y qué frases le hablan a una IA, sin falsas alarmas en avisos comunes.
- **Nodos**: `node pruebas\probar_nodos.js` corre en memoria los nodos de entrada y el de validación, y revisa que sin la clave local no responda ningún webhook.
- **Extensión, lectura**: `node pruebas\probar_extension.js` abre páginas inventadas en Chrome o Edge sin ventana y revisa qué oferta lee, que no salga ningún dato personal, que en LinkedIn no lea nada sin selección y que no pida permisos de más.
- **Extensión en el navegador**: en `pruebas\navegadores`, `npm install` y después `node probar.js chrome` (o `edge`, o `firefox`). Carga la extensión de verdad y hace el recorrido completo contra un servidor simulado. Con `CV_N8N=http://localhost:PUERTO` usa un n8n de prueba.
- **"Abrir el programa"**: `node pruebas\probar_abrir_programa.js` revisa que solo lo pueda usar nuestra extensión y que no acepte otra cosa. En `pruebas\navegadores`, `node abrir_programa.js chrome` (o `edge`, o `firefox`) lo abre de verdad con un n8n simulado; cerrá n8n antes.
- **Actualización de la extensión**: en `pruebas\navegadores`, `node actualizar_chromium.js chrome` (o `edge`) y `node actualizar_firefox.js`, que usa Firefox Nightly porque deja instalar sin firma. `node pruebas\probar_firma.js` prueba la firma y la publicación con una Mozilla simulada.
- **Mis postulaciones**: `node pruebas\probar_postulaciones.js` prueba la lista, los cambios de estado y el CSV en una carpeta temporal.
- **Workflow armado**: `node pruebas\verificar_workflow.js` revisa que compile el código de cada nodo y que las conexiones estén bien.
- **Sin navegador**: la página llama a `POST /webhook/cv/procesar` (multipart con `modo` = `detectar`, `adaptar`, `convertir`, `traducir`, `ordenar` o `regenerar`, `senales` (opcional, junto con `aviso`: las direcciones que delatan el ATS, como manda la extensión), `motor` = `claude_code` o `api`, `idioma` = `auto`, `es` o `en`, `url`, `aviso` (texto pegado, con `puesto` y `empresa` opcionales), `notas` y los archivos `oferta` y `cv`) y responde JSON. Por ejemplo:
  ```
  curl -X POST "http://localhost:5678/webhook/cv/procesar?t=CLAVE" -F modo=detectar -F url=https://jobs.lever.co/empresa/123
  ```
  `CLAVE` es el contenido de `token_local.txt`, que se crea al instalar. La página la manda sola en cada pedido: sin ella, cualquier otra web abierta en tu navegador podría leer o pisar tu CV mientras n8n está prendido. No la compartas.

  Los mensajes salen en español; para otro idioma, agregá `&lang=en` a la dirección. El editor del CV usa `GET /webhook/cv/maestro` (devuelve `{ok, existe, md}`) y `POST /webhook/cv/maestro` (multipart con `md`; respalda la versión anterior en `historial_cv\`). Importar usa `POST /webhook/cv/importar` (multipart con `archivo`; devuelve `{ok, md, texto, avisos}`) y "Ordenar con Claude" manda ese `texto` como archivo `cv` con `modo=ordenar`. Los archivos se bajan con `GET /webhook/cv/archivo?carpeta=...&nombre=...` (con `&ver=1` se abren en el navegador). Mis postulaciones usa `GET /webhook/cv/postulaciones` y `POST /webhook/cv/postulaciones` (multipart con `carpeta` y `estado` = `generada`, `enviada`, `entrevista`, `oferta` o `rechazo`). Tu lista de ATS usa `GET /webhook/cv/ats` y `POST /webhook/cv/ats` (multipart con `accion` = `agregar` o `borrar`, `nombre`, `dominio` y `tips`). El tema y el idioma se guardan con `POST /webhook/cv/tema` (multipart con `tema` = `auto`, `claro` u `oscuro`, e `idioma` = `auto` o un código como `en`).

### Estructura

Cómo encajan las piezas y por qué, en [ARQUITECTURA.md](ARQUITECTURA.md).

| Ruta | Para qué sirve |
|---|---|
| `web\` | La página web, en pedazos. n8n los junta y la sirve en `/webhook/cv` |
| `fuente_workflow\` | Código de los nodos del flujo y `assemble.py`, que arma el workflow |
| `idiomas\` | Los textos del programa, un archivo por idioma |
| `scripts\textos.js`, `.py`, `.ps1` | Buscan cada texto en el idioma elegido (página y flujo, Python, instalador) |
| `scripts\idiomas.js` | Para traducir: crea, revisa y muestra un idioma |
| `scripts\ats_detector.js` | Detección del ATS y del portal, y perfil de cada uno |
| `scripts\validador.js` | Control anti-invento: compara el CV adaptado con el tuyo |
| `scripts\cobertura.js` | Palabras clave del aviso y cuántas cubre tu CV |
| `scripts\idioma.js` | Idioma del aviso y reglas de idioma para Claude |
| `scripts\md_parser.js`, `md_a_cvjson.js` | Pasan el CV en Markdown al formato intermedio `cv.json` |
| `scripts\render_pdf.py`, `render_docx.js` | Generan el PDF y el DOCX desde `cv.json` |
| `scripts\cv_a_texto.js` | Pasa `cv.json` a Markdown, texto plano y LaTeX |
| `scripts\vista_pdf.py` | Pasa cada página del PDF a PNG para la vista previa |
| `scripts\importar_cv.py`, `importar.bat` | Pasan un CV en PDF, DOCX, TeX o TXT a Markdown, sin IA |
| `render.bat`, `convertir_md.bat` | Atajos para generar los archivos |
| `scripts\postulaciones.js` | Lista tus postulaciones y cambia su estado |
| `scripts\comunes.js` | Lo que usan varios: hora de la PC, rutas de Windows, acentos y estados |
| `scripts\claude_code.js` | Llama a Claude Code (`claude -p`) con tu suscripción |
| `scripts\descargar_pagina.js` | Baja la oferta de la URL; si se carga con JavaScript, la abre con Edge o Chrome sin ventana |
| `instalar.bat`, `instalar.ps1`, `iniciar_n8n.bat` | Instalación y arranque |
| `actualizar.ps1` | Baja e instala la última release |
| `requirements.txt`, `scripts\dependencias.py` | Librerías de Python con su versión probada, y el chequeo de que estén |
| `.github\` | Pruebas, releases y cálculo de la versión |
| `extension\` | La extensión para el navegador. Chrome y los demás Chromium cargan esta carpeta |
| `scripts\navegador\` | Lo que deja que la extensión encuentre y abra el programa |
| `scripts\empaquetar_extension.js` | Arma la extensión para Firefox, lista para firmar |
| `demo\` | La demo web; `demo\armar.js` la arma con los scripts reales |
| `cv_ejemplo.md` | CV de ejemplo con datos inventados |
| `pruebas\` | API simulada, pruebas de detección y lista de ofertas de prueba |
| `salidas\` | Una carpeta por postulación (no se sube a git) |
| `ats_propios.json` | Tu lista de ATS, la que armás desde la página (no se sube a git) |
| `preferencias.json` | El tema y el idioma que elegiste en la página (no se sube a git) |
| `historial_cv\` | Versiones anteriores de tu CV, una por cada vez que guardás desde la página (no se sube a git) |
| `importados\` | Lugar de paso de los CV que importás; se borran al leerlos (no se sube a git) |

## Problemas comunes

- **La extensión dice "No encontré el programa en esta PC"**: abrí `iniciar_n8n.bat` una vez y tocá **Reintentar**. Si moviste la carpeta, también se arregla así.
- **La extensión dice "El programa está abierto, pero no contesta"**: quedó abierta una versión anterior. Cerrá su ventana y volvé a abrirlo.
- **La extensión dice "Esta página no se puede leer"**: los navegadores no dejan leer sus propias páginas, las tiendas de extensiones ni algunos PDF. Copiá el texto y pegalo en la página del programa.
- **"Unrecognized node type: executeCommand"**: abriste n8n sin `iniciar_n8n.bat`. Ese archivo habilita el nodo que genera el PDF.
- **Error 401 en "Claude API"**: la API key está mal o no está cargada.
- **"Claude Code no tiene la sesión iniciada"**: corré `claude auth login` en una terminal. Si dice que no lo encuentra, instalalo o indicá la ruta del ejecutable en la variable de entorno `CV_CLAUDE_BIN`.
- **"Llegaste al límite de uso de tu plan"**: es el límite de tu suscripción de Claude. Esperá a que se renueve o elegí la API key.
- **"Access to the file is not allowed"**: n8n solo puede escribir dentro de la carpeta del proyecto. Si la moviste, corré `instalar.bat` de nuevo.
- **"El programa se actualizó y falta reiniciarlo"**: cerrá la ventana del programa y volvé a abrirlo. Si sigue, corré `instalar.bat`.
- **n8n pide crear una cuenta ("Set up owner account")**: cerrá la ventana del programa y volvé a abrirlo con `iniciar_n8n.bat`: la crea solo y deja los datos en `acceso_n8n.txt`.
- **n8n pide mail y clave ("Sign in")**: están en `acceso_n8n.txt`. Si perdiste el archivo, cerrá el programa, corré `n8n user-management:reset` en una terminal y volvé a abrirlo. Borra solo la cuenta, no tu CV ni el flujo.
- **La página no abre o dice "webhook not registered"**: en el editor (`http://localhost:5678`), entrá al workflow "CV adaptado a ATS" y fijate que esté publicado.
- **"El sitio bloquea las descargas automáticas" o "pide iniciar sesión"**: abrí la oferta en tu navegador, copiá el texto y pegalo en la página (o guardala con Ctrl+S y subí el `.html`).
- **"No encontré Edge ni Chrome"**: instalá uno o indicá la ruta del navegador en la variable de entorno `CV_NAVEGADOR`. También podés subir la página guardada.
- **Windows no deja abrir `conectar.bat`**: avisa porque es un archivo bajado de internet y sin firma. Tocá "Más información" y "Ejecutar de todas formas", o abrí `iniciar_n8n.bat` en la carpeta del programa, que hace lo mismo. Su contenido está en [`scripts\navegador\conectar.bat`](scripts/navegador/conectar.bat).
- **La página muestra un error**: dice en qué paso falló y por qué. En **Executions** del editor de n8n no queda nada: el flow no guarda las corridas, para que tu CV no quede copiado en su base.
- **Falla la instalación de n8n con un error de Visual Studio**: el instalador ya lo evita. Si instalás n8n a mano con Node 26, usá `npm install -g n8n --ignore-scripts` y mirá la función `Instalar-Nativos` en `instalar.ps1`.

## Licencia

MIT. Ver [LICENSE](LICENSE).
