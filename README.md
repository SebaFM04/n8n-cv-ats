# CV adaptado a ATS con n8n

Un flujo de [n8n](https://n8n.io) que corre en tu PC y te ayuda a postularte a trabajos:

1. **Detecta qué ATS usa la oferta** (Workday, Greenhouse, Lever, SuccessFactors, Teamtailor, HiringRoom y unos 25 más), o si está publicada en un portal como LinkedIn o Computrabajo.
2. **Adapta tu CV a esa oferta con Claude**, usando solo lo que está en tu CV. No inventa experiencia, tecnologías ni proyectos.
3. **Genera el CV en PDF y DOCX** aptos para ATS: una columna, sin tablas ni imágenes, fuentes embebidas y texto seleccionable.
4. **Te deja un informe** con el ATS detectado, en qué se basó, qué palabras del aviso cubrís, cuáles no tenés y qué términos revisar a mano.

También convierte tu CV en Markdown a PDF y DOCX sin usar IA.

> Funciona en Windows 10 u 11. Necesitás una API key de Anthropic (se saca en [console.anthropic.com](https://console.anthropic.com)) solo para el modo que adapta el CV.

## Instalación

1. Bajá el proyecto: botón verde **Code > Download ZIP** y descomprimilo, o `git clone` si usás git.
2. Doble clic en **`instalar.bat`**. Instala lo que falte (Node.js, Python, n8n y las librerías para el PDF y el DOCX) e importa el flujo en n8n.
3. Cuando te lo pida, pegá tu API key de Anthropic. Si apretás Enter sin pegar nada, la podés cargar después (ver [Cargar la API key](#cargar-o-cambiar-la-api-key)).
4. Si el instalador dice que Node o Python "se instalaron pero esta ventana no los ve", cerrá la ventana y corré `instalar.bat` de nuevo.

## Tu CV

El flujo usa **`cv_maestro.md`**, tu CV en formato Markdown. Si no existe, el instalador copia `cv_ejemplo.md` con ese nombre: abrilo con cualquier editor de texto y reemplazá los datos por los tuyos.

Ese archivo es la **única fuente de verdad**: la IA puede elegir, ordenar y reescribir lo que está ahí, pero no agregar nada. Si hiciste algo nuevo, agregalo vos.

`cv_maestro.md` no se sube a git (está en `.gitignore`), así que tus datos quedan solo en tu PC.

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
- El nombre y los datos de contacto siempre salen de tu CV: la IA no los puede tocar.
- Al convertir, se saca el formato Markdown, los enlaces quedan como texto visible, las fechas pasan a MM/AAAA y los guiones largos a guiones simples.

## Uso

1. Doble clic en **`iniciar_n8n.bat`** y dejá esa ventana abierta.
2. En unos segundos se abre la página **`http://localhost:5678/webhook/cv`**.
3. Elegí qué querés hacer:
   - **Detectar ATS**: pegá la URL de la oferta o subí la página guardada. Te dice qué ATS usa, con qué confianza y en qué se basó. Es gratis: no usa la API.
   - **Adaptar mi CV**: lo mismo, más tu CV adaptado en PDF y DOCX. Usa la API de Claude.
   - **Convertir mi CV**: pasa tu CV en Markdown a PDF y DOCX sin cambiar nada. No usa IA.
4. Opcional: subí otro CV en Markdown (si no, se usa `cv_maestro.md`) y escribí notas para la IA, por ejemplo "priorizá el backend".
5. Al terminar, la página muestra el resultado y los botones para bajar el PDF, el DOCX y el informe. Todo queda guardado también en `salidas\<fecha>_<hora>_<empresa>_<puesto>\`.

**Antes de mandar el CV, mirá la sección "Revisar antes de mandar"**: lista los términos que puso la IA y que no están en tu CV.

### ¿URL o página guardada?

Con la URL alcanza para la mayoría de las ofertas. Guardá la página y subila cuando:
- la oferta pide iniciar sesión (LinkedIn suele hacerlo);
- la descripción se carga después de abrir la página. El informe te avisa si parece incompleta.

### Convertir sin abrir n8n

Arrastrá cualquier `.md` sobre **`convertir_md.bat`**. Genera el PDF y el DOCX al lado del archivo.

## Cómo detecta el ATS

Junta señales de la URL y del HTML de la oferta, y les da más peso a las más confiables:

| Señal | Ejemplo | Peso |
|---|---|---|
| La URL de la oferta es del ATS | `jobs.lever.co/...`, `...myworkdayjobs.com/...`, `?gh_jid=` | alto |
| El botón "Postularme" lleva al ATS | `<a href="https://boards.greenhouse.io/...">Postularme</a>` | alto |
| La página carga un script o iframe del ATS | `boards.greenhouse.io/embed/...` | medio |
| La página carga imágenes o estilos del ATS | `teamtailor-cdn.com`, `ashbyprd.com` | medio |
| El nombre del ATS aparece en el texto | "experiencia con Workday" | bajo, solo no alcanza |

- Si la oferta está en un portal (LinkedIn, Computrabajo, Bumeran, ZonaJobs, Get on Board, Indeed, Glassdoor), lo indica. Si el botón "Postularme" lleva a otro sitio, lo abre una vez para buscar el ATS real.
- LinkedIn no muestra ese enlace sin iniciar sesión: en ese caso el informe te pide que pegues la URL a la que te lleva el botón.
- El informe dice la confianza (alta, media o baja) y en qué señales se basó.

La lista de ATS y portales está en [`scripts/ats_detector.js`](scripts/ats_detector.js).

## Cargar o cambiar la API key

1. Abrí `http://localhost:5678`.
2. Entrá a **Overview > Credentials > Anthropic API**.
3. En **Value** pegá tu key (el campo **Name** tiene que decir `x-api-key`) y guardá.

La key queda cifrada dentro de n8n, nunca en la carpeta del proyecto.

## Cambiar el modelo

El modelo (por defecto `claude-sonnet-5-5`) está arriba de todo en [`fuente_workflow/01_entradas.js`](fuente_workflow/01_entradas.js). Si lo cambiás, volvé a correr `instalar.bat` para reimportar el flujo.

## Para desarrolladores

El flujo no se edita en n8n: el código de cada nodo está en `fuente_workflow\` y `assemble.py` arma `workflow_cv_ats.json`.

1. Editá los `.js` de `fuente_workflow\` o de `scripts\`.
2. Armá el workflow: `python fuente_workflow\assemble.py workflow_cv_ats.json`
3. Con n8n apagado, importalo y publicalo (con las mismas variables de entorno que `iniciar_n8n.bat`):
   ```
   n8n import:workflow --input=workflow_cv_ats.json
   n8n publish:workflow --id=cvAtsWorkflow001
   ```

### Pruebas

- **Detección de ATS**: `node pruebas\probar_ats.js` (con `-v` muestra la evidencia). Usa páginas reales de ofertas que no se suben al repo; bajalas con `node pruebas\descargar_ats.js`. Las ofertas vencen: si alguna da 404, cambiá la URL en `pruebas\ats\urls.tsv`.
- **Flujo completo sin gastar API**: `python pruebas\mock_claude.py` levanta una API de Claude simulada en `127.0.0.1:9999`. Armá una copia del workflow que apunte ahí con `python fuente_workflow\assemble.py pruebas\workflow_prueba.json http://127.0.0.1:9999/v1/messages` e importala. La respuesta simulada trae "Go" y "MCP" inventados a propósito: el informe tiene que marcarlos.
- **Sin navegador**: la página llama a `POST /webhook/cv/procesar` (multipart con `modo` = `detectar`, `adaptar` o `convertir`, `url`, `notas` y los archivos `oferta` y `cv`) y responde JSON. Por ejemplo:
  ```
  curl -X POST http://localhost:5678/webhook/cv/procesar -F modo=detectar -F url=https://jobs.lever.co/empresa/123
  ```

### Estructura

| Ruta | Para qué sirve |
|---|---|
| `web\index.html` | La página web (la sirve n8n en `/webhook/cv`) |
| `fuente_workflow\` | Código de los nodos del flujo y `assemble.py`, que arma el workflow |
| `scripts\ats_detector.js` | Detección del ATS y del portal |
| `scripts\md_parser.js`, `md_a_cvjson.js` | Pasan el CV en Markdown al formato intermedio `cv.json` |
| `scripts\render_pdf.py`, `render_docx.js` | Generan el PDF y el DOCX desde `cv.json` |
| `render.bat`, `convertir_md.bat` | Atajos para generar los archivos |
| `instalar.bat`, `instalar.ps1`, `iniciar_n8n.bat` | Instalación y arranque |
| `cv_ejemplo.md` | CV de ejemplo con datos inventados |
| `pruebas\` | API simulada, pruebas de detección y lista de ofertas de prueba |
| `salidas\` | Una carpeta por postulación (no se sube a git) |

## Problemas comunes

- **"Unrecognized node type: executeCommand"**: abriste n8n sin `iniciar_n8n.bat`. Ese archivo habilita el nodo que genera el PDF.
- **Error 401 en "Claude API"**: la API key está mal o no está cargada.
- **"Access to the file is not allowed"**: n8n solo puede escribir dentro de la carpeta del proyecto. Si la moviste, corré `instalar.bat` de nuevo.
- **La página no abre o dice "webhook not registered"**: en el editor (`http://localhost:5678`), entrá al workflow "CV adaptado a ATS" y fijate que esté publicado.
- **La página muestra un error**: dice en qué paso falló. Para ver el detalle, en el editor entrá a **Executions**.
- **Falla la instalación de n8n con un error de Visual Studio**: el instalador ya lo evita. Si instalás n8n a mano con Node 26, usá `npm install -g n8n --ignore-scripts` y mirá la función `Instalar-Nativos` en `instalar.ps1`.

## Licencia

MIT. Ver [LICENSE](LICENSE).
