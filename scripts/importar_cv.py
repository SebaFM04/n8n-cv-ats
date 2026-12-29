"""Pasa un CV en .md, .txt, .tex, .docx o .pdf al Markdown del proyecto, sin IA.

Uso: python importar_cv.py archivo [--borrar] [--idioma en]
Imprime un JSON: {"ok": true, "md": "...", "texto": "...", "avisos": [...]} o {"ok": false, "message": "..."}.
- md: el CV en el formato que entiende scripts/md_parser.js (para cargarlo en "Editar mi CV").
- texto: el texto tal cual salió del archivo (para "Ordenar con Claude").
--idioma: idioma de los mensajes, de idiomas/ (por defecto, español).
--borrar: borra el archivo de entrada al terminar (lo usa n8n con la copia que deja en importados\\).

Nunca agrega texto: solo reordena y marca (títulos, viñetas, negritas) lo que ya está en el archivo.
Lo que no reconoce queda como párrafo, y en el editor aparece como texto libre.
Sin dependencias fuera de la biblioteca estándar, salvo pypdfium2 para los PDF.
"""

import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

from textos import t as mensaje

MAX_BYTES = 5 * 1024 * 1024
SECCIONES = re.compile(
    r"^(perfil( profesional)?|resumen( profesional)?|sobre m[ií]|acerca de m[ií]|objetivo|summary|professional summary|profile|about( me)?|"
    r"experiencia( laboral| profesional)?|antecedentes laborales|work experience|professional experience|experience|employment( history)?|"
    r"proyectos( destacados| personales| acad[eé]micos)?|projects|"
    r"educaci[oó]n|formaci[oó]n( acad[eé]mica)?|estudios|education|"
    r"habilidades( t[eé]cnicas)?|conocimientos( t[eé]cnicos)?|aptitudes|competencias|tecnolog[ií]as|skills|technical skills|"
    r"cursos( y certificaciones)?|certificaciones|certificados|courses( and certifications)?|certifications|"
    r"idiomas|languages|contacto|contact|referencias|references|voluntariado|volunteering|logros|achievements|intereses|interests)$",
    re.I,
)
EXPERIENCIA = re.compile(r"EXPERIENCIA|EXPERIENCE|TRABAJO|EMPLEO|EMPLOYMENT|LABORAL", re.I)
EDUCACION = re.compile(r"EDUCACI|EDUCATION|FORMACI[OÓ]N|ESTUDIOS", re.I)
PROYECTOS = re.compile(r"PROYECTO|PROJECT", re.I)
VINETA = re.compile(r"^\s*[•▪●◦‣∙·\-\*–+]\s+")
FECHA = re.compile(r"(\b(19|20)\d{2}\b|actualidad|presente|en curso|present|current|in progress)", re.I)
KV = re.compile(r"^([^:|•]{2,40}):\s+(\S.*)$")


def es_titulo(t, mayus_ok=True):
    s = t.strip().rstrip(":")
    if not s or len(s) > 50 or "|" in s or "@" in s:
        return False
    if SECCIONES.match(s):
        return True
    letras = [c for c in s if c.isalpha()]
    return mayus_ok and len(letras) >= 4 and all(c.isupper() for c in letras) and not re.search(r"\d", s)


def termina_en_fecha(t):
    ultima = re.split(r"\s+\|\s+", t)[-1]
    return bool(FECHA.search(ultima))


def sin_vineta(t):
    return VINETA.sub("", t, count=1).strip()


# ---------------------------------------------------------------------------
# Líneas -> Markdown. Cada línea: {"t": texto, "vin": viñeta, "tit": título de sección, "neg": toda en negrita, "ita": itálica}
# ---------------------------------------------------------------------------
def lineas_a_md(lineas, unir_cortadas=False):
    lineas = [dict(l, t=re.sub(r"\s+", " ", l["t"]).strip()) for l in lineas]  # noqa: E741
    lineas = [l for l in lineas if l["t"]]  # noqa: E741
    if not lineas:
        return "", [mensaje("importar.sin_texto")]
    avisos = []
    nombre = lineas[0]["t"]
    i = 1
    cabecera = []
    while i < len(lineas) and not (lineas[i].get("tit") or es_titulo(lineas[i]["t"])):
        t = lineas[i]["t"]
        # PDF: una línea larga que se cortó sigue en la de abajo
        # (si la de abajo tiene mail, números, barras o comas, es una línea de contacto y no la sigue)
        if (
            unir_cortadas
            and cabecera
            and (cabecera[-1].endswith(("|", ",")) or (len(cabecera[-1]) >= 85 and not re.search(r"[@\d/,]|\.[a-z]{2,}\b", t)))
        ):
            cabecera[-1] = f"{cabecera[-1]} {t}"
        else:
            cabecera.append(t)
        i += 1
    md = [f"# {nombre}", ""]
    for c in cabecera:
        md += [c, ""]

    secciones = 0
    while i < len(lineas):
        titulo = lineas[i]["t"].rstrip(":").strip()
        i += 1
        cuerpo = []
        while i < len(lineas) and not (lineas[i].get("tit") or es_titulo(lineas[i]["t"])):
            cuerpo.append(lineas[i])
            i += 1
        secciones += 1
        md += [f"## {titulo.upper()}", ""]
        md += seccion_a_md(titulo, cuerpo, unir_cortadas)
    if not secciones:
        avisos.append(mensaje("importar.sin_secciones"))
    return re.sub(r"\n{3,}", "\n\n", "\n".join(md)).strip() + "\n", avisos


def seccion_a_md(titulo, cuerpo, unir_cortadas):
    tipo = "exp" if EXPERIENCIA.search(titulo) else "edu" if EDUCACION.search(titulo) else "proj" if PROYECTOS.search(titulo) else ""
    items = []  # [tipo, texto] con tipo b, p, kv, edu, entrada
    j = 0
    while j < len(cuerpo):
        l = cuerpo[j]  # noqa: E741
        t = l["t"]
        sig = cuerpo[j + 1] if j + 1 < len(cuerpo) else None
        es_vin = l.get("vin") or bool(VINETA.match(t))
        if es_vin:
            items.append(["b", sin_vineta(t)])
        elif tipo == "edu" and (" | " in t or (unir_cortadas and sig and " | " in sig["t"] and not termina_en_fecha(t))):
            # Una línea de estudios cortada sigue hasta que aparece la fecha
            while unir_cortadas and not termina_en_fecha(t) and sig and not (sig.get("vin") or VINETA.match(sig["t"])):
                j += 1
                t = f"{t} {sig['t']}"
                sig = cuerpo[j + 1] if j + 1 < len(cuerpo) else None
            # ...y lo que quedó de la fecha en la línea de abajo, como "(en curso)"
            while (
                unir_cortadas
                and sig
                and " | " not in sig["t"]
                and re.match(r"[(a-záéíóúñ]", sig["t"])
                and not (sig.get("vin") or VINETA.match(sig["t"]))
            ):
                j += 1
                t = f"{t} {sig['t']}"
                sig = cuerpo[j + 1] if j + 1 < len(cuerpo) else None
            items.append(["edu", t])
        elif (
            tipo in ("exp", "proj")
            and sig
            and not (sig.get("vin") or VINETA.match(sig["t"]))
            and (
                (tipo == "exp" and " | " in sig["t"] and termina_en_fecha(sig["t"]))
                or (tipo == "proj" and (l.get("neg") or len(sig["t"]) <= 60) and not KV.match(t))
            )
        ):
            items.append(["entrada", t, sig["t"]])
            j += 1
        elif tipo == "proj" and (l.get("neg") or (sig and (sig.get("vin") or VINETA.match(sig["t"])))) and not KV.match(t):
            items.append(["entrada", t, ""])
        elif KV.match(t) and not (tipo == "" and len(t) > 160 and t.count(":") == 1 and t.endswith(".") and not items):
            items.append(["kv", t])
        elif (
            unir_cortadas
            and items
            and items[-1][0] in ("b", "p", "kv")
            and not (items[-1][1].endswith((".", "!", "?")) and t[:1].isupper() and items[-1][0] != "p")
        ):
            items[-1][1] = f"{items[-1][1]} {t}"
        elif items and items[-1][0] == "p" and unir_cortadas:
            items[-1][1] = f"{items[-1][1]} {t}"
        else:
            items.append(["p", t])
        j += 1

    md = []
    anterior = ""
    for it in items:
        k = it[0]
        if anterior and not (k == "b" and anterior in ("b", "entrada")) and not (k in ("kv", "edu") and anterior == k):
            md.append("")
        if k == "b":
            md.append(f"- {it[1]}")
        elif k == "p":
            md.append(it[1])
        elif k == "kv":
            m = KV.match(it[1])
            md.append(f"- **{m.group(1).strip()}:** {m.group(2).strip()}")
        elif k == "edu":
            partes = re.split(r"\s+\|\s+", it[1])
            # Fecha: con números, o la última parte si dice "en curso", "actualidad"...
            fechas = [p for k, p in enumerate(partes) if k and FECHA.search(p) and (re.search(r"\d", p) or k == len(partes) - 1)]
            resto = [p for p in partes if p not in fechas]
            md.append("- " + " | ".join([resto[0]] + [f"**{p}**" for p in resto[1:]] + [f"*{f}*" for f in fechas]))
        elif k == "entrada":
            md.append(entrada_md(tipo, it[1], it[2]))
        anterior = k
    md.append("")
    return md


def entrada_md(tipo, linea, sub):
    """Título de un trabajo o proyecto y la línea de abajo ("Empresa | fechas" o el contexto del proyecto)."""
    if tipo == "exp":
        partes = re.split(r"\s+\|\s+", sub) if sub else []
        fechas = [p for p in partes if FECHA.search(p) and re.search(r"\d|actualidad|presente|present|current", p, re.I)]
        empresa = [p for p in partes if p not in fechas]
        return "### " + " | ".join([f"**{e}**" for e in empresa] + [linea] + [f"*{f}*" for f in fechas])
    return "### " + " | ".join([linea] + ([f"*{p}*" for p in re.split(r"\s+\|\s+", sub)] if sub else []))


# ---------------------------------------------------------------------------
# Formatos
# ---------------------------------------------------------------------------
def desde_texto(texto, unir_cortadas=False):
    return lineas_a_md([{"t": l} for l in texto.splitlines()], unir_cortadas)  # noqa: E741


def desde_pdf(ruta):
    try:
        import pypdfium2 as pdfium
    except ImportError:
        raise RuntimeError(mensaje("importar.falta_pdf"))  # noqa: B904
    doc = pdfium.PdfDocument(str(ruta))
    paginas = []
    try:
        for i in range(len(doc)):
            tp = doc[i].get_textpage()
            paginas.append(tp.get_text_bounded())
            tp.close()
    finally:
        doc.close()
    texto = "\n".join(paginas).replace("\r\n", "\n").replace("\r", "\n")
    if len(re.sub(r"\s", "", texto)) < 40:
        raise RuntimeError(mensaje("importar.pdf_imagen"))
    md, avisos = lineas_a_md([{"t": l} for l in texto.split("\n")], unir_cortadas=True)  # noqa: E741
    return md, texto, avisos


W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def desde_docx(ruta):
    with zipfile.ZipFile(ruta) as z:
        xml = z.read("word/document.xml")
    raiz = ET.fromstring(xml)
    lineas = []
    for p in raiz.iter(W + "p"):
        estilo = p.find(f"{W}pPr/{W}pStyle")
        estilo = (estilo.get(W + "val") if estilo is not None else "").lower()
        num = p.find(f"{W}pPr/{W}numPr") is not None
        partes = []
        negritas = []
        italicas = []
        for r in p.iter(W + "r"):
            txt = "".join((x.text or "") if x.tag == W + "t" else "\t" if x.tag == W + "tab" else "" for x in r)
            if not txt:
                continue
            rpr = r.find(W + "rPr")

            def activo(tag):
                e = rpr.find(W + tag) if rpr is not None else None  # noqa: B023
                return e is not None and e.get(W + "val", "true") not in ("0", "false")

            partes.append(txt)
            negritas.append(activo("b") or txt.isspace())
            italicas.append(activo("i") or txt.isspace())
        texto = "".join(partes).replace("\t", " ").strip()
        if not texto:
            continue
        tit = bool(re.match(r"(heading|ttulo|titulo)\s*1|heading1|ttulo1", estilo))
        vin = num or "list" in estilo or "lista" in estilo or "prrafodelista" in estilo
        lineas.append(
            {
                "t": ("- " + texto) if vin and not VINETA.match(texto) else texto,
                "tit": tit,
                "vin": vin,
                "neg": bool(negritas) and all(negritas),
                "ita": bool(italicas) and all(italicas),
            }
        )
    texto = "\n".join(l["t"] for l in lineas)  # noqa: E741
    md, avisos = lineas_a_md(lineas)
    return md, texto, avisos


# --- LaTeX ---
ACENTOS = {"'": "\u0301", "`": "\u0300", "^": "\u0302", '"': "\u0308", "~": "\u0303"}


def sin_tex(s):
    s = re.sub(r"(?<!\\)%.*", "", s)
    s = re.sub(r"\\([\'`^\"~])\{?([A-Za-z])\}?", lambda m: __import__("unicodedata").normalize("NFC", m.group(2) + ACENTOS[m.group(1)]), s)
    for a, b in [
        (r"\textbar{}", "|"),
        (r"\textbar", "|"),
        (r"\textasciitilde{}", "~"),
        (r"\textasciicircum{}", "^"),
        (r"\textbackslash{}", "\\"),
        (r"\&", "&"),
        (r"\%", "%"),
        (r"\$", "$"),
        (r"\#", "#"),
        (r"\_", "_"),
        (r"\{", "{"),
        (r"\}", "}"),
        ("---", "-"),
        ("--", "-"),
        ("``", '"'),
        ("''", '"'),
    ]:
        s = s.replace(a, b)
    return re.sub(r"(?<!\\)~", " ", s)


def args_tex(s, pos, n):
    """Lee n argumentos {…} desde pos (respeta llaves anidadas). Devuelve (lista, fin)."""
    args = []
    while len(args) < n:
        while pos < len(s) and s[pos] in " \t\n":
            pos += 1
        if pos >= len(s) or s[pos] != "{":
            break
        nivel, ini = 0, pos
        while pos < len(s):
            if s[pos] == "\\":
                pos += 2
                continue
            if s[pos] == "{":
                nivel += 1
            elif s[pos] == "}":
                nivel -= 1
                if nivel == 0:
                    break
            pos += 1
        args.append(s[ini + 1 : pos])
        pos += 1
    return args, pos


def plano_tex(s):
    r"""Saca los comandos de formato: \textbf{x} -> x, \href{u}{t} -> t, \\ -> salto de línea."""
    s = re.sub(r"(?<!\\)%.*", "", s)
    # Lo que tiene que sobrevivir a la limpieza se marca con caracteres de control y se repone al final
    marcas = [
        (r"\textbar{}", "\x01", "|"),
        (r"\textbar", "\x01", "|"),
        (r"\{", "\x02", "{"),
        (r"\}", "\x03", "}"),
        (r"\textbackslash{}", "\x04", "\\"),
        (r"\textasciitilde{}", "\x05", "~"),
        (r"\textasciicircum{}", "\x06", "^"),
    ]
    for a, b, _ in marcas:
        s = s.replace(a, b)
    s = re.sub(r"\\href\{[^{}]*\}\{([^{}]*)\}", "\x00\\1", s)
    s = re.sub(
        r"\\(LARGE|Large|large|huge|Huge|small|footnotesize|normalsize|bfseries|itshape|scshape|centering|par|medskip|smallskip|bigskip|noindent|hfill|vfill)(?![A-Za-z])",
        " ",
        s,
    )
    for _ in range(4):
        s = re.sub(r"\\[A-Za-z]+\*?(\[[^\]]*\])?\{([^{}]*)\}", "\x00\\2", s)
    s = re.sub(r"\\\\(\[[^\]]*\])?", "\n", s)
    s = re.sub(r"\\[A-Za-z]+\*?", " ", s)
    s = sin_tex(s.replace("{", "").replace("}", "").replace("\x00", ""))
    for _, b, c in marcas:
        s = s.replace(b, c)
    return s


def desde_tex(fuente):
    cuerpo = fuente.split("\\begin{document}", 1)[-1].split("\\end{document}", 1)[0]
    cuerpo = re.sub(r"(?<!\\)%.*", "", cuerpo)
    # Las macros del proyecto (\cvjob, \cvproj, \cvedu, \cvkv) y el resto de los comandos comunes, a líneas con marcas
    lineas = []
    pos = 0
    token = re.compile(
        r"\\(cvjob|cvproj|cvedu|cvkv|section\*?|subsection\*?|item|begin\{center\}|end\{center\}|begin\{[a-z*]+\}|end\{[a-z*]+\}|par\b|\\(?:\[[^\]]*\])?)"
    )
    texto_suelto = []

    def volcar():
        t = plano_tex("".join(texto_suelto))
        texto_suelto.clear()
        for l in t.split("\n"):  # noqa: E741
            if l.strip():
                lineas.append({"t": l.strip()})

    while True:
        m = token.search(cuerpo, pos)
        if not m:
            texto_suelto.append(cuerpo[pos:])
            break
        texto_suelto.append(cuerpo[pos : m.start()])
        cmd = m.group(1)
        pos = m.end()
        if cmd in ("cvjob", "cvproj", "cvedu", "cvkv") or cmd.startswith(("section", "subsection")):
            volcar()
            n = {"cvjob": 2, "cvproj": 2, "cvedu": 3, "cvkv": 2}.get(cmd, 1)
            args, pos = args_tex(cuerpo, pos, n)
            a = [plano_tex(x).strip() for x in args] + [""] * (n - len(args))
            if cmd.startswith("section"):
                lineas.append({"t": a[0], "tit": True})
            elif cmd.startswith("subsection"):
                lineas.append({"t": a[0], "neg": True})
            elif cmd == "cvjob":
                lineas.append({"t": a[0], "neg": True})
                lineas.append({"t": a[1]})
            elif cmd == "cvproj":
                lineas.append({"t": a[0], "neg": True})
                if a[1]:
                    lineas.append({"t": a[1], "ita": True})
            elif cmd == "cvedu":
                lineas.append({"t": " ".join(x for x in a if x).strip()})
            elif cmd == "cvkv":
                lineas.append({"t": f"{a[0]}: {a[1]}"})
        elif cmd == "item":
            volcar()
            texto_suelto.append("- ")
        else:  # \\, \par, begin/end: corte de línea
            volcar()
    volcar()
    lineas = [l for l in lineas if l["t"] and l["t"] != "-"]  # noqa: E741
    texto = "\n".join(l["t"] for l in lineas)  # noqa: E741
    md, avisos = lineas_a_md(lineas)
    return md, texto, avisos


def importar(ruta):
    ruta = Path(ruta)
    ext = ruta.suffix.lower().lstrip(".")
    if ruta.stat().st_size > MAX_BYTES:
        raise RuntimeError(mensaje("importar.pesado"))
    avisos = []
    if ext in ("md", "markdown"):
        md = ruta.read_text(encoding="utf-8-sig")
        return {"md": md, "texto": md, "avisos": avisos}
    if ext == "txt":
        texto = leer_texto(ruta)
        # Un .txt que ya es el Markdown del proyecto (# Nombre y secciones ##) pasa tal cual
        if re.search(r"^#\s+\S", texto, re.M) and re.search(r"^##\s+\S", texto, re.M):
            return {"md": texto, "texto": texto, "avisos": avisos}
        md, avisos = desde_texto(texto)
    elif ext == "tex":
        texto_tex = leer_texto(ruta)
        md, texto, avisos = desde_tex(texto_tex)
    elif ext == "docx":
        md, texto, avisos = desde_docx(ruta)
    elif ext == "pdf":
        md, texto, avisos = desde_pdf(ruta)
    else:
        raise RuntimeError(mensaje("importar.formato2"))
    avisos.insert(0, mensaje("importar.convertido", formato=ext.upper()))
    return {"md": md, "texto": texto, "avisos": avisos}


def leer_texto(ruta):
    datos = ruta.read_bytes()
    for cod in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return datos.decode(cod)
        except UnicodeDecodeError:
            continue
    return datos.decode("utf-8", errors="replace")


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"ok": False, "message": "Uso: importar_cv.py archivo [--borrar]"}))
        return 0
    ruta = Path(sys.argv[1])
    try:
        r = importar(ruta)
        salida = {"ok": True, **r}
    except zipfile.BadZipFile:
        salida = {"ok": False, "message": mensaje("importar.docx_roto")}
    except Exception as e:  # el motivo va a la página
        salida = {"ok": False, "message": str(e)}
    finally:
        if "--borrar" in sys.argv[2:]:
            try:
                ruta.unlink()
            except OSError:
                pass
    print(json.dumps(salida, ensure_ascii=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
