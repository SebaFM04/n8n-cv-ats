# Arquitectura

Todo corre en la PC del usuario. n8n sirve la página, orquesta los pasos y guarda los archivos. A internet salen solo la descarga de la oferta, el pedido a Claude y la búsqueda de versiones nuevas.

```mermaid
flowchart LR
  P["Página web<br>(web/index.html)"] -->|clave local| E[Obtener entradas]
  M[("cv_maestro.md<br>única fuente de verdad")] --> F
  E --> F["Preparar CV fuente<br>(md_parser.js)"]
  F --> A["Detectar ATS y leer la oferta<br>(ats_detector.js, cobertura.js)"]
  A --> C["Claude<br>(claude -p o API)"]
  C --> V["Control anti-invento<br>(validador.js, sin IA)"]
  M --> V
  F -->|convertir, sin IA| J
  V --> J[("cv.json")]
  J --> R[PDF, DOCX, TeX, TXT, MD]
  R --> P
  X["Extensión del navegador<br>(extension/)"] -->|oferta que estás viendo| P
```

## Cinco decisiones

### 1. El workflow se arma desde código

Los workflows de n8n son un JSON enorme con el código metido en strings: imposible de revisar en un diff y de probar. Acá cada nodo es un `.js` en `fuente_workflow/` y [`assemble.py`](fuente_workflow/assemble.py) arma el JSON, inyectando los módulos de `scripts/` donde hacen falta.

Gracias a eso, el mismo `validador.js` corre en n8n, en las pruebas con Node y en el navegador de la [demo](https://sebafm04.github.io/n8n-cv-ats/), y los nodos se prueban en memoria, sin levantar n8n ([`correr_nodo.js`](pruebas/correr_nodo.js)).

**El costo:** no se puede editar desde la interfaz de n8n. Un cambio hecho ahí se pierde al reimportar, que pasa solo cuando cambia el código: `assemble.py` le pone al flujo una huella y al arrancar se compara con la del que tiene n8n.

### 2. `cv.json` es el contrato

Entre leer un CV y dibujarlo hay un formato intermedio chico: secciones con párrafos, trabajos, proyectos, estudios y viñetas. Claude devuelve eso (con un esquema JSON), el control trabaja sobre eso y los cinco formatos salen de ahí. Agregar un formato es escribir una función; cambiar de modelo no toca nada del resto.

**El costo:** lo que no entra en el esquema no existe. No hay fotos, columnas ni diseños propios, que de todos modos los ATS leen mal.

### 3. Verificar en vez de confiar

El pedido le prohíbe a Claude agregar datos, pero un pedido no es una garantía. Después de cada respuesta, [`validador.js`](scripts/validador.js) empareja cada trabajo, estudio y proyecto con el original, y con reglas fijas repone lo que tiene una única respuesta correcta (fechas, empresas), saca lo que no existe y marca lo que necesita ojos (números, tecnologías, niveles).

Son reglas y no otra IA porque así el resultado se repite, corre en milisegundos y se puede probar: [`trampas.js`](pruebas/trampas.js) tiene CV alterados que se tienen que detectar, legítimos que no se tienen que marcar en rojo y casos que se sabe que pasan.

**El costo:** compara datos, no sentido. "Amplio dominio de C#" pasa si C# está en tu CV. Por eso la página muestra qué cambió, línea por línea, y pide leerlo antes de mandarlo.

### 4. La extensión muestra la página, no la reescribe

El panel de la extensión carga adentro la misma página que sirve n8n. La extensión solo lee la oferta de la pestaña y se la pasa con un mensaje; el formulario, el resultado y las descargas ya estaban hechos. Una mejora de la página llega al panel sin tocar la extensión.

También es la opción más segura: la clave local queda en la página, así que la extensión no la conoce, y adaptar es siempre un clic en la página, así que la extensión no puede gastar tu plan de Claude.

**El costo:** la extensión no hace nada sin n8n prendido. Por eso puede abrirlo: el navegador llama a `scripts\navegador\abrir_programa.js`, que solo sabe abrir `iniciar_n8n.bat` y no recibe rutas ni comandos. El navegador tampoco le deja ver carpetas, así que para indicarle dónde está el programa baja `conectar.bat`, que lo pregunta con una ventana de Windows.

### 5. La extensión se actualiza sin pasar por las tiendas

Chrome y los demás Chromium solo actualizan solos lo que viene de una tienda. Acá cargan la carpeta del programa, que `actualizar.ps1` ya mantiene al día: al cerrarse el panel, la extensión compara su versión con la del disco y, si hay una más nueva, se recarga. Firefox sí permite distribuir por cuenta propia: el manifest le dice dónde buscar (`update_url`) y el pipeline publica ahí cada versión firmada por Mozilla.

**El costo:** esa dirección no se puede cambiar nunca, porque cada Firefox sigue preguntando en la de la versión que tiene instalada. Y en Chromium hay que dejar activado el modo de desarrollador.

## Seguridad

- n8n escucha solo en `127.0.0.1`, y cada webhook pide una clave local que solo tiene la página. Sin eso, cualquier web abierta en el navegador podría pedirle el CV a `localhost`.
- n8n deja que cualquiera cree su cuenta de administrador mientras no exista, y alcanza con un formulario mandado por otra web. Quien entra al editor puede correr comandos en la PC, así que `iniciar_n8n.bat` la crea antes de que n8n escuche ([`estado_n8n.js`](scripts/estado_n8n.js)), con una clave al azar que queda en `acceso_n8n.txt`. Nunca pisa una cuenta que ya existe.
- Qué se obedece depende del origen, no de lo que diga el texto. Las reglas del programa y las notas de la persona son instrucciones; el CV es la única fuente de datos; la oferta es solo un dato.
- El texto de la oferta es de un tercero. [`texto_oferta.js`](scripts/texto_oferta.js) descarta lo que la página esconde (letra blanca o de tamaño cero, por ejemplo), saca las frases dirigidas a una IA y se las muestra a la persona. Son reglas fijas, así que no se depende de ellas: el resultado pasa igual por el control, que marca toda frase o sección que no salga del CV.
- Lo que queda de la oferta va delimitado en el pedido, como dato y no como instrucciones, y sin los signos con los que podría cerrar ese bloque. Claude Code corre sin herramientas, así que aunque el aviso intentara algo, no puede leer archivos ni ejecutar nada.
- El botón "Postularme" y las redirecciones de una oferta solo se siguen si llevan a un sitio público: nunca a esta PC ni a la red local (un router, por ejemplo).
- La extensión usa `activeTab`: puede leer solo la pestaña donde tocaste el ícono. No pide acceso a los sitios que visitás ni deja código en ellos. Con la sesión abierta, una página puede traer datos tuyos o de otras personas, así que manda el texto de la oferta y las direcciones que delatan el ATS, nunca la página entera.
- La página solo acepta ofertas de la extensión: compara su ID en Chromium, que es fijo, y el esquema `moz-extension` en Firefox, donde el ID cambia en cada PC. Metida dentro de cualquier otra web no muestra nada ni contesta.
- Las descargas solo leen dentro de `salidas/`, con los nombres validados.
- La demo publica una política de contenido que le impide hacer pedidos a cualquier sitio.

## Límites

- Solo Windows para el usuario final. Las pruebas corren también en Linux.
- La detección del ATS depende de huellas en la página: un ATS nuevo sale "No identificado" hasta que se agrega.
- Las palabras clave salen de un diccionario de tecnología: en otros rubros la cobertura encuentra poco.
- Los avisos que están dentro de un marco de otro sitio se leen solo si seleccionás el texto y usás el clic derecho.
- No se postula solo ni esquiva controles anti-bots, a propósito.
