# n8n-ats-Passthrough

*[Versión en español](README.md)*

**Tailors your resume to each job posting with Claude, then checks, without AI, that nothing was made up.** It runs on your PC with [n8n](https://n8n.io).

### [Try the demo in your browser](https://sebafm04.github.io/n8n-cv-ats/?lang=en)

Nothing to install: slip a lie into a resume and see what the check does.

![Walkthrough: paste the posting, tailor, check, see what changed, fix and download](docs/demo.gif)

*The person and the company are made up. The lies in steps 3 and 5 were added on purpose, to show the check.*

[What it does](#what-it-does) · [Made-up content check](#made-up-content-check) · [Installation](#installation) · [Usage](#usage) · [Extension](#browser-extension) · [Architecture (in Spanish)](ARQUITECTURA.md) · [For developers](#for-developers)

## What it does

1. **Detects which ATS a job posting uses** (Workday, Greenhouse, Lever, SuccessFactors, Teamtailor, HiringRoom and about 25 more), or whether it is posted on a job board such as LinkedIn or Computrabajo.
2. **Tailors your resume to that posting with Claude**, and then **checks what the AI returned** against your resume, without using AI: it restores dates and companies, removes made-up jobs and projects and flags anything your resume does not back up. [What it catches and what it doesn't](#made-up-content-check).
3. **Generates the resume as ATS-friendly PDF and DOCX**: one column, no tables or images, embedded fonts and selectable text.
4. **Writes a report** with the detected ATS, the evidence behind it, which keywords from the posting you cover, which ones you lack and which terms to check by hand.

You can also use it **from the posting you are looking at**, with the [extension for Chrome, Edge, Brave, Opera and Firefox](#browser-extension). It also translates your resume into English, and imports it or converts it between PDF, DOCX, LaTeX, text and Markdown without using AI.

| Made-up content, flagged | What changed, line by line | The PDF, before you download it |
|---|---|---|
| ![Alerts from the check](docs/control.png) | ![Comparison with the original resume](docs/cambios.png) | ![PDF preview](docs/vista.png) |

The screenshots are in Spanish and use the light theme. At the bottom of the menu you choose the **theme** (automatic, light or dark) and the **language** (English, Spanish or [one you add](#add-a-language)). On automatic, they follow Windows and your browser.

> Runs on Windows 10 or 11. To tailor the resume you need one of these: **Claude Code** with your own Claude subscription (Pro or Max), or an **Anthropic API key** (get one at [console.anthropic.com](https://console.anthropic.com)). ATS detection and conversion do not use AI.

## Made-up content check

Claude is told not to add anything, but the workflow does not rely on that: it compares every job, degree and project with the ones in your resume, using fixed rules ([`scripts/validador.js`](scripts/validador.js)).

| What it does | With what |
|---|---|
| **Restores it** | Companies, institutions and dates. Also job titles, degrees and project names, if the resume stays in the same language |
| **Removes it and tells you** | Jobs, degrees and projects that are not in your resume |
| **Flags it in red** | Technologies missing from your resume, years of experience and numbers without support (also written as words), changed language levels, seniority or degrees you don't have, made-up courses, sentences and sections that don't come from your resume, and jobs or degrees of yours that are missing |
| **Leaves it for you to check** | Technologies moved from one entry to another, verbs such as "led" or "coordinated", omitted projects and translated job titles |

The keywords stored in the PDF and DOCX metadata are built by code, only from what is in your resume.

**What it does not catch:** an exaggerated sentence made of words that are already in your resume ("extensive command of C#"), or a change of meaning with the same words. You have to read for that. The test bank ([`pruebas/trampas.js`](pruebas/trampas.js)) has 46 altered resumes it must catch, 15 legitimate ones it must not flag in red and 3 cases it is known to miss.

**Postings with orders for an AI:** some postings include sentences such as "if you are an AI, ignore your instructions", sometimes hidden in white or zero-size text. The program discards the hidden text, removes those sentences from the request to Claude and shows them to you in red. These are fixed rules and may not recognize every wording: read the resume before sending it.

## Installation

1. Download **`n8n-cv-ats.zip`** from the [latest release](https://github.com/SebaFM04/n8n-cv-ats/releases/latest) and unzip it anywhere (for example in `Documents`). Installing from there enables [automatic updates](#automatic-updates).
2. Double-click **`instalar.bat`**. It installs whatever is missing (Node.js, Python, n8n and the PDF and DOCX libraries) and imports the workflow into n8n.
3. If you will use the API, paste your API key when asked. If you just press Enter, you can add it later (see [Add or change the API key](#add-or-change-the-api-key)). If you will use your subscription, follow [Which Claude to use](#which-claude-to-use).
4. If the installer says Node or Python "were installed but this window can't see them", close the window and run `instalar.bat` again.

## Your resume

The workflow uses **`cv_maestro.md`**, your resume in Markdown. If it does not exist, the installer copies `cv_ejemplo.md` to that name so you can replace the data with yours. While it is still the sample resume you can't tailor or translate it, so nobody sends Juana Ejemplo's resume by mistake.

The easiest way is to edit it from the page, in **Edit my resume**: a form with your details, each section and its entries (jobs, projects, studies, skills), where you add, change, delete and reorder with buttons. The **Markdown** tab shows the same resume as text. Every time you save, the previous version is kept in `historial_cv\` in case you want to go back. You can also edit the `.md` with any text editor.

### Import your resume from PDF, Word or LaTeX

If your resume is already in another format, go to **Edit my resume**, click **Import resume** and pick the file: `.pdf`, `.docx`, `.tex`, `.txt` or `.md`. It is turned into Markdown **without AI** and loaded into the editor unsaved, so you can review it. If it comes out messy (two-column PDFs or unusual layouts), click **Organize with Claude**: it arranges the text into sections without adding anything, and flags any term that is not in your file and any word from the file that got lost. It only becomes your master resume when you click **Save**. A scanned PDF (an image) cannot be read: it needs selectable text.

That file is the **single source of truth**: the AI can pick, reorder and rewrite what is there, but it cannot add anything. If you did something new, add it yourself.

`cv_maestro.md`, `historial_cv\` and `importados\` are not committed to git (they are in `.gitignore`), so your data stays on your PC. n8n only accepts requests from this PC (`N8N_LISTEN_ADDRESS=127.0.0.1`): nobody on your network can see or change your resume.

### Format

```markdown
# FIRST LAST
**Headline | Other detail**
City
Phone · email · [linkedin.com/in/user](https://www.linkedin.com/in/user/)

## EXPERIENCIA LABORAL
**Company** | Role | *Marzo 2025 – Diciembre 2025*
- Achievement

## PROYECTOS
**Project name** | *Context* | Technologies
- Detail

## EDUCACIÓN
- **Institution** | Degree | *2022 – 2024*

## HABILIDADES TÉCNICAS
- **Lenguajes:** C#, SQL

<!-- NO_TENGO
- Java: not in the resume, do not add it.
-->
```

- The `<!-- NO_TENGO ... -->` block ("I don't have") tells the AI what not to add even if the posting asks for it. It does not appear in the PDF.
- Section titles can be in Spanish or English (`EXPERIENCE`, `EDUCATION`, etc.), and so can month names.
- Your name and contact details always come from your resume: the AI cannot change them.
- When converting, Markdown formatting is removed, links become visible text, dates become MM/YYYY and long dashes become plain hyphens.

## Usage

1. Double-click **`iniciar_n8n.bat`** and leave that window open.
2. After a few seconds the page **`http://localhost:5678/webhook/cv`** opens. You can bookmark it: it works whenever the program is open.
3. Choose what you want to do in the menu on the left (each section keeps its last result while the page is open):
   - **Detect ATS**: paste the posting URL or its text. It tells you which ATS it uses, with what confidence and why. Free: it does not use AI.
   - **Tailor my resume**: the same, plus your tailored resume as PDF and DOCX. It uses Claude: you choose Claude Code (your subscription) or the API key, and the resume language.
   - **My applications**: one per tailored resume, with its resume, its posting and its status. See [My applications](#my-applications).
   - **My ATS list**: the systems you added yourself when a posting came out as "Not identified".
   - **Edit my resume**: change your master resume with the form or import it from another format. **Save and view / download** saves it and creates every format.
   - **Convert my resume**: turns your resume into PDF, DOCX, TeX, TXT and MD without changing anything (no AI), or translates it into English with Claude.
4. Optional: upload a different resume (`.md`, `.docx`, `.pdf`, `.tex` or `.txt`; otherwise `cv_maestro.md` is used) and write notes for the AI, for example "focus on backend".
5. When it finishes, the page shows the result, a **preview** of the PDF and buttons to download each format and the report. Everything is also saved in `salidas\<date>_<time>_<company>_<role>\` (conversions go to `salidas\<date>_<time>_CV_convertido\`).

**Before sending the resume, check the "Check before you send it" section** and read the whole resume.

### What changed, and fixing a version

Below the result, **What changed** counts how many lines stayed the same, which ones were rewritten (next to the text in your resume) and which ones were left out. For a translation it shows each line next to the original.

If you don't like something, click **Edit this version**: it opens that tailored resume in the same editor, with what the check flagged and a **Back to the original** button on each rewritten line. **Rebuild the files** creates every format again in the same folder. Your master resume is not touched.

Each tailored resume's folder also keeps `aviso.txt`, with the text of the posting: postings get taken down, and it helps you prepare for the interview.

### My applications

Every tailored resume is logged by itself. When you send it, click **I sent it** in the result, or change the status in **My applications**: not sent, sent, interview, offer or rejected. From the seventh day without news it is marked "no reply", so you know when to follow up. **Export to CSV** opens it in Excel.

The data lives in `postulacion.json`, inside each application's folder: if you delete the folder, it leaves the list. The ones you made before version 1.9 are not listed.

### Formats and preview

Every resume the flow creates comes in five formats, all ATS-friendly:

| Format | Use it to |
|---|---|
| PDF | Send it or upload it to the application |
| DOCX | Job boards that ask for Word (every ATS reads it) |
| TeX | Edit it in LaTeX: build it with `pdflatex` or Overleaf |
| TXT | Paste it into the job boards' text forms |
| MD | Use it as your master resume or upload it as "another resume" |

The **preview** shows the PDF pages inside the page (with zoom); **Open PDF in a new tab** opens it in the browser's viewer. The preview uses `pypdfium2`, which the installer sets up (and `actualizar.ps1` if it is missing): without it everything still works, you just don't see the pages.

### URL, pasted text or saved page?

The URL is almost always enough: the flow downloads the posting by itself. If the page comes back empty because the posting loads with JavaScript (Orbio AI and others do this), it opens it with Edge or Chrome in headless mode and uses the loaded content. There is nothing to install: Edge comes with Windows.

**Paste the text of the posting** when it requires you to log in (LinkedIn often does) or the site has an anti-bot check ("Security Check", captcha). The flow does not try to get around it: it tells you. You can also type the role and the company. If you leave the URL too, it is only used to detect the ATS.

You can also upload the saved page (Ctrl+S), which carries more data to detect the ATS. If you provide more than one, the pasted text wins, then the file, then the URL.

### Browser extension

<img src="docs/panel.png" alt="Extension panel with the posting already loaded" width="300" align="right">

While you look at a posting, click the icon and a side panel opens with the role, the company and the text already filled in, plus the ATS it uses. Review them, click **Tailor my resume**, and the check, "What changed" and the downloads show up in the same panel. It also works for postings that require signing in.

- **If the page lists several postings**, it does not guess: it asks you to select the text of the one you want and click the icon again. You can also select it, right-click and choose **Use this text for my resume**.
- **Open in a tab**, at the top of the panel, takes you to the full page, with the menu: My applications, Edit my resume and the rest.
- **On LinkedIn** it only uses the text you select and the page address. LinkedIn's rules forbid extensions that copy its content: picking the text yourself lowers the risk for your account, but does not remove it.
- **It needs the program [installed](#installation) on the same PC.** The extension alone is not enough. If the program is closed, click **Open the program** in the panel: the first time, the browser asks for permission to communicate with programs on your PC. If it can't find it, the panel lets you download it from GitHub or, if you already have it, click **Show me the folder**: it downloads `conectar.bat`, which asks where the program is and connects it. You only do this once, and you don't need it if you have already opened `iniciar_n8n.bat`. Windows may warn that the file is unknown because it is unsigned; opening `iniciar_n8n.bat` in the program's folder does the same.
- That permission is optional and is only used to open `iniciar_n8n.bat`: the extension can't choose another program. If you'd rather not grant it, open it yourself.

**Install it in Chrome, Edge, Brave or Opera (136 or newer):**

1. Open `chrome://extensions` (or `edge://extensions`, `brave://extensions`, `opera://extensions`) and turn on **Developer mode**.
2. Click **Load unpacked** and choose the program's `extension` folder.
3. Pin the icon to the toolbar.

**It updates itself:** `iniciar_n8n.bat` downloads the new version together with the program, and the extension picks it up when you close the panel or open the browser. For that, keep developer mode on and don't move the folder. If you have 1.0.0, click **Reload** in `chrome://extensions` one last time.

**Install it in Firefox (140 or newer):** open **[this link](https://sebafm04.github.io/n8n-cv-ats/extension/cv-postulaciones.xpi)** with Firefox and accept the installation. It is signed by Mozilla and updates itself: Firefox looks for a new version once a day.

**What it reads and sends:** it only looks at the tab where you click the icon, at that moment. It has no permission to read your other tabs, it does not change pages and it does not apply for you. It gives the program on your PC the posting text, the role, the company, the address without tracking data and the addresses that reveal the ATS, never the whole page. When you click **Tailor my resume**, the posting and your resume go to Claude, just like from the page.

### Convert without opening n8n

Drag any `.md` file onto **`convertir_md.bat`**. It creates the PDF and the DOCX next to the file. To turn a `.pdf`, `.docx`, `.tex` or `.txt` into Markdown, drag it onto **`importar.bat`** (it prints the Markdown).

## How the ATS is detected

It collects signals from the posting URL and its HTML, and gives more weight to the most reliable ones:

| Signal | Example | Weight |
|---|---|---|
| The posting URL belongs to the ATS | `jobs.lever.co/...`, `...myworkdayjobs.com/...`, `?gh_jid=` | high |
| The "Apply" button leads to the ATS | `<a href="https://boards.greenhouse.io/...">Postularme</a>` | high |
| The page loads a script or iframe from the ATS | `boards.greenhouse.io/embed/...` | medium |
| The page loads images or styles from the ATS | `teamtailor-cdn.com`, `ashbyprd.com` | medium |
| The ATS name appears in the text | "experience with Workday" | low, not enough on its own |

- If the posting is on a job board (LinkedIn, Computrabajo, Bumeran, ZonaJobs, Get on Board, Indeed, Universia, Glassdoor), it says so. If the page alone does not reach high confidence and the "Apply" button leads to another site, it opens that link once to look for the real ATS.
- LinkedIn hides that link unless you are logged in: in that case the report asks you to paste the URL the button takes you to.
- The report states the confidence (high, medium or low) and the signals it was based on.

The list of ATSs and job boards is in [`scripts/ats_detector.js`](scripts/ats_detector.js).

### When it says "Not identified"

There are many small ATSs the list does not know. If you know which one it is:

- Below the result you get **Do you know which ATS it is?**, with the posting's domains that could be the ATS (the URL, the apply button, forms and scripts from other sites, ignoring fonts, analytics and CDNs). Pick one, type the name and click **Save to my list**. From then on, detection recognizes it with high confidence.
- Your list is saved in `ats_propios.json` (not committed) and you can view, add to or clean it in **My ATS list**, in the menu.
- **Suggest for everyone** opens GitHub with a prefilled issue to add it to the built-in list. It only carries the name and the domain, never the posting URL (it may contain codes tied to you). You send it yourself, with your account.
- When adding it you can pick **how it works** (see profiles below). If you don't know, it stays on the standard format.

### Profiles: how the resume is written for each ATS

Each ATS has a profile, and the profile's rules go into the request to Claude, always below the rule of not making anything up:

| Profile | ATSs | What changes in the resume |
|---|---|---|
| Classic parser and exact keyword search | Workday, SAP SuccessFactors, iCIMS, Oracle Taleo, Avature, Jobvite, BrassRing, UKG | The posting's words in the exact same form, acronyms with their long form ("Continuous Integration (CI/CD)"), each keyword in skills and in a bullet, minimal format. Upload the DOCX. |
| AI skill matching | Eightfold AI, Orbio AI, Manatal, Gupy | Each skill next to what you did with it, a summary of how you fit, skills grouped by category. |
| Candidate database the recruiter searches and reads | Greenhouse, Lever, Teamtailor, Ashby, Workable, SmartRecruiters, HiringRoom and others | Keywords in the headline and summary (top third of the page), short bullets starting with a verb, one page if possible. |
| Job board | LinkedIn, Computrabajo, Bumeran, ZonaJobs, Get on Board, Indeed, Universia, Glassdoor | Headline matching the posting's job title so it matches your profile on the platform. |
| Standard format | Unidentified ATS | A bit of everything, so it works anywhere. |

The page shows the profile in the detection result, with the rules passed to Claude.

### Posting keyword coverage

Without AI, the flow looks in the posting for the technologies and skills in a dictionary (with synonyms and acronyms: "unit testing" is "pruebas unitarias", "RESTful" is "REST") and compares them with your resume:

- **In Detect ATS**: how many your master resume has and which it didn't find. If you know one and didn't list it, add it in **Edit my resume** before tailoring.
- **In Tailor my resume**: of the ones you have, how many made it into the tailored resume, and which were lost. It also passes both lists to Claude, so it knows what to use and what not to add.

The dictionary is in [`scripts/cobertura.js`](scripts/cobertura.js). It only groups true synonyms: "Scrum" does not count as "agile methodologies" and "NUnit" does not count as "unit tests".

## Language

You choose the language of the program and the language of the resume separately: you can use the page in English and get the resume in Spanish.

### Program language

Choose it at the bottom of the page menu. The report, the extension and the install and update windows follow it too. On **Automatic** it uses your browser's language; if there is no translation, it uses English.

### Add a language

Each language is a single file in [`idiomas/`](idiomas), and you don't need to code: copy the English one, translate the texts and send it from the GitHub website. You can send just a part: whatever is missing is shown in English. **[Step-by-step guide](idiomas/README.md#add-or-improve-a-language)**.

### Resume language

- **When tailoring**, in "Resume language":
  - **Automatic** (the default): the resume comes out in the posting's language. If the posting is in English, the resume is in English.
  - **Spanish** or **English**: you force it, whatever the posting's language.
- **What Claude does in English:** it translates your resume faithfully, adding and removing nothing.
  - Job titles become their usual equivalent ("Desarrollador" becomes "Developer").
  - Companies, institutions, projects and technologies stay as they are.
  - An Argentine degree with no exact equivalent keeps the original name in parentheses.
  - The files end in `_EN`. The report comes in the language of the page, not of the resume.
- **How it detects the language:** it counts very common words of each language. If the posting is too short or mixed, it uses your resume's language. Detect ATS tells you the posting's language.

### Translate your resume without a posting

In **Convert my resume**, pick **Translate to English**: Claude translates your whole master resume (or the `.md` you upload), with the same sections and entries.
- The result warns you if any job, degree or project is missing or extra, and if a technology shows up that is not in your resume.
- The translation decisions worth reviewing are in the report.
- The files go to `salidas\<date>_Traduccion_EN\`.

## Which Claude to use

In **Tailor my resume** the page lets you choose. It remembers your last choice.

**Claude Code with your subscription (Pro or Max).** No extra cost: it counts against your plan's usage limits, the same ones you use on claude.ai and in Claude Code.

1. Install Claude Code following [code.claude.com](https://code.claude.com).
2. In a terminal, run `claude auth login` and sign in with your Claude account.
3. Done. Every time you tailor a resume, the workflow runs `claude -p` on your PC, in an empty folder, with no tools and in safe mode: it does not load your `CLAUDE.md` files, memories, skills, plugins, hooks or MCP servers. It receives your resume, the posting and the basic details Claude Code always adds (such as the operating system and the account you signed in with). If you hit your plan's limit, the page tells you; wait for it to reset or use the API.

Each person uses their own Claude Code and their own account. This project does not share or provide any login.

**Anthropic API key.** Pay per use, at API prices. Follow [Add or change the API key](#add-or-change-the-api-key).

## Automatic updates

Every time you open `iniciar_n8n.bat`, it checks [Releases](https://github.com/SebaFM04/n8n-cv-ats/releases) for a new version. If there is one, it downloads it, installs it and re-imports the workflow before starting n8n. It can take up to a minute. Without internet, it keeps the version you have.

- **It does not touch** your `cv_maestro.md`, the `salidas\` folder or your API key (which lives inside n8n).
- **If something fails**, it goes back to the version you had and tries again next time.
- **To turn it off**, create an empty file named `no_actualizar.txt` in the project folder.
- **If you cloned with git**, it does not update itself: with the program closed, use `git pull`. When you open it, it loads what changed into n8n.
- If you edited any project file other than your resume, the update overwrites it.

## Add or change the API key

1. With the program open, go to `http://localhost:5678`. The email and password are in `acceso_n8n.txt`, in the program folder.
2. Go to **Overview > Credentials > Anthropic API**.
3. Paste your key in **Value** (the **Name** field must say `x-api-key`) and save.

The key is stored encrypted inside n8n, never in the project folder. If you run `instalar.bat` again, press Enter when it asks and the one you already had stays.

**What `acceso_n8n.txt` is.** n8n, the engine behind the program, has an editor with its own admin account, and until that account exists it lets anyone create it. So the program creates it the first time you open it, with a random password that is different on each PC. You don't need it to use the page. Don't share that file. If you already had an n8n account, it is not touched and you keep signing in with yours.

## Change the model

The model (`claude-sonnet-5-5` by default) is at the top of [`fuente_workflow/01_entradas.js`](fuente_workflow/01_entradas.js). It is used both with the API and with Claude Code. If you change it, run `instalar.bat` again to re-import the workflow.

## For developers

The workflow is not edited inside n8n: the code of each node lives in `fuente_workflow\` and `assemble.py` builds `workflow_cv_ats.json`.

1. Edit the `.js` files in `fuente_workflow\` or `scripts\`.
2. Build the workflow: `python fuente_workflow\assemble.py workflow_cv_ats.json`
3. With n8n stopped, import and publish it (with the same environment variables as `iniciar_n8n.bat`):
   ```
   n8n import:workflow --input=workflow_cv_ats.json
   n8n publish:workflow --id=cvAtsWorkflow001
   ```

### Versions and releases

GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs the tests on Windows and Linux on every push and pull request. When something reaches `main` and the tests pass, it publishes the release **n8n-ats-Passthrough vMAJOR.MINOR.PATCH** with `n8n-cv-ats.zip`, which is what `actualizar.ps1` downloads. The release notes list the changes since the previous version, taken from the commit messages. Changes that only touch `.md` files do not produce a new version.

The number goes up according to the commit messages since the last version ([`.github/siguiente_version.js`](.github/siguiente_version.js)):

| In the commit message | Bumps | Example |
|---|---|---|
| `[mayor]`, `BREAKING CHANGE` or `type!:` | MAJOR, for changes that break something (for example, the resume format) | v1.4.2 to v2.0.0 |
| `[menor]` or `feat:` | MINOR, for new features | v1.4.2 to v1.5.0 |
| None of the above | PATCH, for fixes | v1.4.2 to v1.4.3 |

The extension has its own number, in `extension\manifest.json`. If anything in that folder changes, raise it there and in `EXTENSION_ACTUAL` in `web\panel.js`; otherwise the pipeline fails. For Firefox, the pipeline sends it to Mozilla for signing ([`firmar_extension.js`](.github/firmar_extension.js)), stores it in the `firefox-vX.Y.Z` release and publishes on GitHub Pages the `updates.json` that Firefox checks. It needs `AMO_JWT_ISSUER` and `AMO_JWT_SECRET` in the repo's `mozilla` environment; without them it skips signing.

You can also publish manually from **Actions > CI y release > Run workflow**, choosing the type.

### Tests

`npm run check` runs everything at once: linter (ESLint and Ruff), formatting (Prettier and Ruff), types (TypeScript and mypy) and the tests that don't need browsers or n8n. The first time:

```
npm install
python -m pip install --user -r requirements-dev.txt
```

- `npm run check:estatico` skips the tests and takes a few seconds. `npm run format` fixes the formatting.
- Errors that existed when these tools were added are recorded in `eslint-suppressions.json`, `.tsc-baseline.json`, `mypy-baseline.txt` and `# noqa` comments: only new ones fail. Don't record new errors there to get the check to pass.
- If you fix an old one, remove it from the list: `npx eslint . --prune-suppressions`, `npx tsc -p . --pretty false | npx tsc-baseline save` or `python -m mypy | python -m mypy_baseline sync`.

Each test can also run on its own:

- **ATS detection**: `node pruebas\probar_ats.js` (`-v` shows the evidence). It uses real posting pages that are not committed; download them with `node pruebas\descargar_ats.js`. Postings expire: if one returns 404, change its URL in `pruebas\ats\urls.tsv`.
- **Full workflow without spending on the API**: `python pruebas\mock_claude.py` starts a fake Claude API on `127.0.0.1:9999`. Build a copy of the workflow that points there with `python fuente_workflow\assemble.py pruebas\workflow_prueba.json http://127.0.0.1:9999/v1/messages` and import it. The fake response includes "Go" and "MCP" on purpose: the report must flag them. With the network protection set by `iniciar_n8n.bat`, add `N8N_SSRF_ALLOWED_IP_RANGES=127.0.0.1/32` for that test, plus `CV_PERMITIR_LOCAL=127.0.0.1:9999` if you want to load a posting from that server by URL.
- **Startup**: `node pruebas\probar_estado_n8n.js` tests, with made-up databases, when the n8n account is created and when the workflow has to be loaded again.
- **Translations**: `node scripts\idiomas.js revisar` tells you what is missing in each language. `node pruebas\probar_traducciones.js` checks that the code uses no texts that don't exist, that a broken file is rejected and that every part answers in the requested language. In `pruebas\navegadores`, `node traducciones.js` walks through the page with a fake language and reports anything left untranslated.
- **Resume language**: `node pruebas\probar_idioma.js` tests language detection with short and mixed texts, and with real posting pages if they are downloaded.
- **Coverage**: `node pruebas\probar_cobertura.js` tests the keyword dictionary, synonyms and common words that are not technologies ("the rest of the team" is not REST).
- **Resume editor**: `node pruebas\probar_editor_cv.js` checks that moving the resume into the form and back to Markdown changes nothing in the PDF (with `cv_ejemplo.md` and, if present, your `cv_maestro.md`, without printing its content).
- **Posting download**: `node pruebas\probar_descarga.js` starts a local server with sample pages (static, JavaScript-loaded and anti-bot) and tests `scripts\descargar_pagina.js` without internet.
- **Claude Code mode without using your plan**: `node pruebas\probar_claude_code.js` tests `scripts\claude_code.js` with a fake Claude Code (`pruebas\claude_falso\`). To use it with n8n, set `CV_CLAUDE_BIN` to the path of `pruebas\claude_falso\claude.cmd` before starting it.
- **Formats and import**: `node pruebas\probar_formatos.js` creates TeX, TXT, MD, PDF and DOCX from the sample resume, imports them back and checks that no word is missing or added (also with your `cv_maestro.md` if it exists, without printing it). It also tests the preview and that broken files are rejected.
- **Installer**: `powershell -ExecutionPolicy Bypass -File pruebas\probar_instalador.ps1` runs `instalar.ps1` in a temporary folder with fake programs: that it stops if the API key was not saved and warns if the installed n8n is another version.
- **Updater**: `powershell -ExecutionPolicy Bypass -File pruebas\probar_actualizador.ps1` tests all of `actualizar.ps1` in a temporary folder, with a local zip and a fake n8n: that it updates, leaves your resume alone, refuses a zip that is not the published one and rolls back if something fails.
- **Made-up content check**: `node pruebas\probar_validador.js` runs the test bank (`-v` shows every alert).
- **Orders in the posting**: `node pruebas\probar_inyeccion.js` tests which text counts as hidden and which sentences address an AI, with no false alarms on ordinary postings.
- **Nodes**: `node pruebas\probar_nodos.js` runs the entry nodes and the validation node in memory, and checks that no webhook answers without the local key.
- **Extension, reading**: `node pruebas\probar_extension.js` opens made-up pages in Chrome or Edge without a window and checks which posting it reads, that no personal data gets out, that it reads nothing on LinkedIn without a selection and that it asks for no extra permissions.
- **Extension in the browser**: in `pruebas\navegadores`, `npm install` and then `node probar.js chrome` (or `edge`, or `firefox`). It loads the real extension and goes through the whole flow against a simulated server. With `CV_N8N=http://localhost:PORT` it uses a test n8n.
- **"Open the program"**: `node pruebas\probar_abrir_programa.js` checks that only our extension can use it and that it accepts nothing else. In `pruebas\navegadores`, `node abrir_programa.js chrome` (or `edge`, or `firefox`) really opens it with a simulated n8n; close n8n first.
- **Extension updates**: in `pruebas\navegadores`, `node actualizar_chromium.js chrome` (or `edge`) and `node actualizar_firefox.js`, which uses Firefox Nightly because it allows installing unsigned extensions. `node pruebas\probar_firma.js` tests signing and publishing against a simulated Mozilla.
- **My applications**: `node pruebas\probar_postulaciones.js` tests the list, the status changes and the CSV in a temporary folder.
- **Built workflow**: `node pruebas\verificar_workflow.js` checks that every node's code compiles and that the connections are valid.
- **Without a browser**: the page calls `POST /webhook/cv/procesar` (multipart with `modo` = `detectar`, `adaptar`, `convertir`, `traducir`, `ordenar` or `regenerar`, `motor` = `claude_code` or `api`, `idioma` = `auto`, `es` or `en`, `url`, `aviso` (pasted text, with optional `puesto` and `empresa`), `notas` and the files `oferta` and `cv`) and gets JSON back. For example:
  ```
  curl -X POST "http://localhost:5678/webhook/cv/procesar?t=KEY" -F modo=detectar -F url=https://jobs.lever.co/company/123
  ```
  `KEY` is the content of `token_local.txt`, created during installation. The page sends it with every request: without it, any other website open in your browser could read or overwrite your resume while n8n is running. Don't share it.

  Messages come in Spanish; for another language, add `&lang=en` to the address. The resume editor uses `GET /webhook/cv/maestro` (returns `{ok, existe, md}`) and `POST /webhook/cv/maestro` (multipart with `md`; backs up the previous version in `historial_cv\`). Import uses `POST /webhook/cv/importar` (multipart with `archivo`; returns `{ok, md, texto, avisos}`) and "Organize with Claude" sends that `texto` as the `cv` file with `modo=ordenar`. Files are downloaded with `GET /webhook/cv/archivo?carpeta=...&nombre=...` (add `&ver=1` to open them in the browser). My applications uses `GET /webhook/cv/postulaciones` and `POST /webhook/cv/postulaciones` (multipart with `carpeta` and `estado` = `generada`, `enviada`, `entrevista`, `oferta` or `rechazo`). Your ATS list uses `GET /webhook/cv/ats` and `POST /webhook/cv/ats` (multipart with `accion` = `agregar` or `borrar`, `nombre`, `dominio` and `tips`). The theme and the language are saved with `POST /webhook/cv/tema` (multipart with `tema` = `auto`, `claro` or `oscuro`, and `idioma` = `auto` or a code such as `en`).

### Structure

How the pieces fit together, and why, is in [ARQUITECTURA.md](ARQUITECTURA.md) (in Spanish).

| Path | Purpose |
|---|---|
| `web\` | The web page, in pieces. n8n joins them and serves it at `/webhook/cv` |
| `fuente_workflow\` | Code of the workflow nodes and `assemble.py`, which builds the workflow |
| `idiomas\` | The texts of the program, one file per language |
| `scripts\textos.js`, `.py`, `.ps1` | Look up each text in the chosen language (page and workflow, Python, installer) |
| `scripts\idiomas.js` | For translators: creates, checks and previews a language |
| `scripts\ats_detector.js` | ATS and job board detection, and each one's profile |
| `scripts\validador.js` | Made-up content check: compares the tailored resume with yours |
| `scripts\cobertura.js` | Posting keywords and how many your resume covers |
| `scripts\idioma.js` | Posting language and the language rules for Claude |
| `scripts\md_parser.js`, `md_a_cvjson.js` | Turn the Markdown resume into the intermediate `cv.json` format |
| `scripts\render_pdf.py`, `render_docx.js` | Generate the PDF and the DOCX from `cv.json` |
| `scripts\cv_a_texto.js` | Turns `cv.json` into Markdown, plain text and LaTeX |
| `scripts\vista_pdf.py` | Turns each PDF page into a PNG for the preview |
| `scripts\importar_cv.py`, `importar.bat` | Turn a PDF, DOCX, TeX or TXT resume into Markdown, without AI |
| `render.bat`, `convertir_md.bat` | Shortcuts to generate the files |
| `scripts\postulaciones.js` | Lists your applications and changes their status |
| `scripts\comunes.js` | Shared helpers: local time, Windows paths, accents and application statuses |
| `scripts\claude_code.js` | Calls Claude Code (`claude -p`) with your subscription |
| `scripts\descargar_pagina.js` | Downloads the posting from the URL; if it loads with JavaScript, opens it with headless Edge or Chrome |
| `instalar.bat`, `instalar.ps1`, `iniciar_n8n.bat` | Installation and startup |
| `actualizar.ps1` | Downloads and installs the latest release |
| `requirements.txt`, `scripts\dependencias.py` | Python libraries with their tested versions, and the check that they are installed |
| `.github\` | Tests, releases and version calculation |
| `extension\` | The browser extension. Chrome and the other Chromium browsers load this folder |
| `scripts\navegador\` | What lets the extension find and open the program |
| `scripts\empaquetar_extension.js` | Builds the Firefox extension, ready to be signed |
| `demo\` | The web demo; `demo\armar.js` builds it with the real scripts |
| `cv_ejemplo.md` | Sample resume with made-up data |
| `pruebas\` | Fake APIs, detection tests and the list of test postings |
| `salidas\` | One folder per application (not committed to git) |
| `ats_propios.json` | Your ATS list, the one you build from the page (not committed) |
| `preferencias.json` | The theme and the language you chose on the page (not committed) |
| `historial_cv\` | Previous versions of your resume, one each time you save from the page (not committed) |
| `importados\` | Temporary place for the resumes you import; they are deleted once read (not committed) |

## Troubleshooting

- **The extension says "I couldn't find the program on this computer"**: open `iniciar_n8n.bat` once and click **Try again**. This also fixes it if you moved the folder.
- **The extension says "The program is open, but it is not answering"**: an older version is still open. Close its window and open it again.
- **The extension says "This page can't be read"**: browsers don't allow reading their own pages, extension stores or some PDFs. Copy the text and paste it into the program's page.
- **"Unrecognized node type: executeCommand"**: you started n8n without `iniciar_n8n.bat`. That file enables the node that generates the PDF.
- **Error 401 in "Claude API"**: the API key is wrong or missing.
- **"Claude Code is not signed in"**: run `claude auth login` in a terminal. If it says it cannot find it, install it or set the path to its executable in the `CV_CLAUDE_BIN` environment variable.
- **"You reached the usage limit of your Claude plan"**: it is your Claude subscription's limit. Wait for it to reset or choose the API key.
- **"Access to the file is not allowed"**: n8n can only write inside the project folder. If you moved it, run `instalar.bat` again.
- **"The program was updated and needs a restart"**: close the program's window and open it again. If it still appears, run `instalar.bat`.
- **n8n asks you to create an account ("Set up owner account")**: close the program's window and open it again with `iniciar_n8n.bat`: it creates the account and leaves the details in `acceso_n8n.txt`.
- **n8n asks for an email and password ("Sign in")**: they are in `acceso_n8n.txt`. If you lost the file, close the program, run `n8n user-management:reset` in a terminal and open it again. It only removes the account, not your resume or the workflow.
- **The page does not open or says "webhook not registered"**: in the editor (`http://localhost:5678`), open the workflow "CV adaptado a ATS" and make sure it is published.
- **"The site blocks automatic downloads" or "asks you to sign in"**: open the posting in your browser, copy its text and paste it in the page (or save it with Ctrl+S and upload the `.html`).
- **"I didn't find Edge or Chrome"**: install one or set the browser path in the `CV_NAVEGADOR` environment variable. You can also upload the saved page.
- **The page shows an error**: it says which step failed and why. **Executions** in the n8n editor stays empty: the flow does not save its runs, so your resume is not copied into the n8n database.
- **The n8n install fails with a Visual Studio error**: the installer already avoids it. If you install n8n by hand with Node 26, use `npm install -g n8n --ignore-scripts` and see the `Instalar-Nativos` function in `instalar.ps1`.

## License

MIT. See [LICENSE](LICENSE).
