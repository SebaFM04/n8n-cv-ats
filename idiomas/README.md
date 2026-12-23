# Traducciones / Translations

[Español](#sumar-o-mejorar-un-idioma) · [English](#add-or-improve-a-language)

## Sumar o mejorar un idioma

Cada idioma es **un solo archivo** de esta carpeta. No hay que tocar código: el idioma nuevo aparece solo en el menú de la página.

### Desde el navegador, sin instalar nada

1. Abrí [`en.json`](en.json) (o [`es.json`](es.json)) y copiá todo.
2. [Creá un archivo nuevo](https://github.com/SebaFM04/n8n-cv-ats/new/main/idiomas) con el código de tu idioma: `pt.json`, `fr.json`, `it.json`, `pt-BR.json`.
3. Pegá, y en `"_idioma"` poné el nombre del idioma escrito en ese idioma ("Português"). En `"_autor"` va tu usuario de GitHub.
4. Traducí **lo que está a la derecha de los dos puntos**. Lo de la izquierda no se toca.
5. Tocá **Commit changes** y **Create pull request**. GitHub revisa el archivo y, en los detalles del control, te dice qué falta.

**Podés mandar una parte.** Lo que no traduzcas sale en inglés: borrá esas líneas o dejalas como están.

¿No sabés usar GitHub? [Abrí un issue](https://github.com/SebaFM04/n8n-cv-ats/issues/new?template=traduccion.md) y arrastrá el archivo.

Para corregir un idioma que ya está, abrí su archivo y tocá el lápiz.

### Reglas

| En el original | Qué hacer |
|---|---|
| `{nombre}`, `{n}` | Dejalo igual: el programa lo completa. Podés cambiarlo de lugar |
| `**texto**` | Es negrita. Traducí el texto y dejá los asteriscos |
| `[texto](#mi-cv)` | Es un enlace. Traducí el texto y dejá lo que está entre paréntesis |
| `#one` y `#other` | Singular y plural. Si tu idioma tiene más formas, agregá `#few` o `#many` |
| `\n` | Es un salto de línea |
| `\"` | Es una comilla dentro del texto |

- No se puede usar HTML ni agregar direcciones web.
- Usá palabras de todos los días, como si le hablaras a un compañero.
- No traduzcas los nombres de archivos (`iniciar_n8n.bat`) ni de programas.
- Por ahora no andan los idiomas que se escriben de derecha a izquierda.
- Esto traduce el programa. El CV sale en español o en inglés.

### Ver cómo queda, si tenés Node

No hace falta n8n. En la carpeta del proyecto:

```
node scripts/idiomas.js nuevo pt "Português"
node scripts/idiomas.js revisar pt
node scripts/idiomas.js ver pt
```

El primero crea el archivo, el segundo dice qué falta y el tercero abre la página con datos de ejemplo.

---

## Add or improve a language

Each language is **a single file** in this folder. There is no code to change: the new language shows up in the page menu on its own.

### From your browser, with nothing to install

1. Open [`en.json`](en.json) and copy everything.
2. [Create a new file](https://github.com/SebaFM04/n8n-cv-ats/new/main/idiomas) named after your language code: `pt.json`, `fr.json`, `it.json`, `pt-BR.json`.
3. Paste it. In `"_idioma"` write the name of the language, in that language ("Português"). In `"_autor"` write your GitHub user name.
4. Translate **what is to the right of the colon**. Leave the left side as it is.
5. Click **Commit changes** and **Create pull request**. GitHub checks the file and tells you what is missing in the details of the check.

**You can send just a part.** Whatever you don't translate is shown in English: delete those lines or leave them as they are.

New to GitHub? [Open an issue](https://github.com/SebaFM04/n8n-cv-ats/issues/new?template=traduccion.md) and drag the file into it.

To fix a language that is already here, open its file and click the pencil.

### Rules

| In the original | What to do |
|---|---|
| `{nombre}`, `{n}` | Keep it as it is: the program fills it in. You can move it |
| `**text**` | It is bold. Translate the text and keep the asterisks |
| `[text](#mi-cv)` | It is a link. Translate the text and keep what is in parentheses |
| `#one` and `#other` | Singular and plural. If your language has more forms, add `#few` or `#many` |
| `\n` | It is a line break |
| `\"` | It is a quote inside the text |

- HTML and new web addresses are not allowed.
- Use everyday words, as if you were talking to a friend.
- Don't translate file names (`iniciar_n8n.bat`) or program names.
- Right-to-left languages don't work yet.
- This translates the program. The resume comes out in Spanish or English.

### See how it looks, if you have Node

You don't need n8n. In the project folder:

```
node scripts/idiomas.js nuevo pt "Português"
node scripts/idiomas.js revisar pt
node scripts/idiomas.js ver pt
```

The first one creates the file, the second one tells you what is missing and the third one opens the page with sample data.
