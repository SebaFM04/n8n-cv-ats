"""Genera el CV en PDF (apto ATS) a partir de cv.json.
Uso: python render_pdf.py cv.json salida.pdf
"""

import json
import os
import sys
from xml.sax.saxutils import escape as e

from reportlab.lib.enums import TA_CENTER
from reportlab.lib.fonts import addMapping
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import KeepTogether, Paragraph, SimpleDocTemplate
from reportlab.platypus.flowables import HRFlowable

FONT_SETS = [
    ("C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/ariali.ttf"),
    (
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf",
    ),
]


def register_fonts():
    for reg, bold, ital in FONT_SETS:
        if all(os.path.exists(p) for p in (reg, bold, ital)):
            pdfmetrics.registerFont(TTFont("CV", reg))
            pdfmetrics.registerFont(TTFont("CVB", bold))
            pdfmetrics.registerFont(TTFont("CVI", ital))
            addMapping("CV", 0, 0, "CV")
            addMapping("CV", 1, 0, "CVB")
            addMapping("CV", 0, 1, "CVI")
            return
    sys.exit("No encontré una fuente TrueType (Arial o Liberation Sans). / No TrueType font found (Arial or Liberation Sans).")


def main(src, out):
    cv = json.load(open(src, encoding="utf-8"))
    register_fonts()
    base = dict(fontName="CV", fontSize=10, leading=13)
    s_name = ParagraphStyle("n", fontName="CVB", fontSize=17, leading=21, alignment=TA_CENTER)
    s_head = ParagraphStyle("h", fontName="CV", fontSize=10.5, leading=14, alignment=TA_CENTER, spaceBefore=2)
    s_cont = ParagraphStyle("c", fontName="CV", fontSize=9.5, leading=12.5, alignment=TA_CENTER)
    s_sec = ParagraphStyle("s", fontName="CVB", fontSize=11, leading=14, spaceBefore=9, spaceAfter=1)
    s_p = ParagraphStyle("p", **base, spaceBefore=3)
    s_job = ParagraphStyle("j", fontName="CVB", fontSize=10.3, leading=13.5, spaceBefore=6)
    s_sub = ParagraphStyle("sub", fontName="CV", fontSize=10, leading=13)
    s_b = ParagraphStyle("b", **base, bulletFontName="CV", leftIndent=12, bulletIndent=2, spaceBefore=1.5)
    s_kv = ParagraphStyle("kv", **base, spaceBefore=1.5)

    story = [Paragraph(e(cv["name"]), s_name)]
    if cv["headline"]:
        story.append(Paragraph(e(cv["headline"]), s_head))
    story += [Paragraph(e(c), s_cont) for c in cv["contact"]]

    for title, items in cv["sections"]:
        pending = [Paragraph(e(title), s_sec), HRFlowable(width="100%", thickness=0.7, color="#444444", spaceBefore=0, spaceAfter=2)]
        for it in items:
            k = it[0]
            if k == "p":
                f = [Paragraph(e(it[1]), s_p)]
            elif k == "job":
                f = [Paragraph(e(it[1]), s_job)]
                sub = " | ".join(e(x) for x in it[2:4] if x)
                if sub:
                    f.append(Paragraph(sub, s_sub))
            elif k == "proj":
                f = [Paragraph(e(it[1]), s_job)]
                if len(it) > 2 and it[2]:
                    f.append(Paragraph(f"<i>{e(it[2])}</i>", s_sub))
            elif k == "edu":
                resto = " | ".join(e(x) for x in it[2:4] if x)
                f = [Paragraph(f"<b>{e(it[1])}</b>" + (f" | {resto}" if resto else ""), s_kv)]
            elif k == "kv":
                f = [Paragraph(f"<b>{e(it[1])}:</b> {e(it[2])}", s_kv)]
            else:  # "b"
                f = [Paragraph(e(it[1]), s_b, bulletText="•")]
            if pending:
                story.append(KeepTogether(pending + f))
                pending = None
            elif k in ("job", "proj"):
                story.append(KeepTogether(f))
            else:
                story += f

    doc = SimpleDocTemplate(
        out,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=15 * mm,
        bottomMargin=15 * mm,
        title=f"{cv['name']} - CV",
        author=cv["name"],
        subject="Resume" if cv.get("lang") == "en" else "Currículum Vitae",
        keywords=cv.get("keywords", ""),
        creator="CV",
    )
    doc.build(story)
    print("PDF OK:", out)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
