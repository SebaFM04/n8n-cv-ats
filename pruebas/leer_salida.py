"""Lee un PDF o un DOCX generado por el programa, como lo haría un ATS, e imprime un JSON con lo que encontró.
Uso: python pruebas/leer_salida.py archivo.pdf|archivo.docx   (lo llama pruebas/probar_salidas.js)
"""

import ctypes
import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def leer_pdf(ruta):
    import pypdfium2 as pdfium
    import pypdfium2.raw as pdfium_c

    crudo = Path(ruta).read_bytes()
    pdf = pdfium.PdfDocument(ruta)
    # Una fuente que va adentro lleva un prefijo (AAAAAA+Arial). Las que no lo tienen dependen de la PC de quien abre el archivo
    sin_incluir = {n.decode() for n in re.findall(rb"/BaseFont /([^\s+]+)\s", crudo)}
    letras_sin_incluir = set()
    paginas = []
    for pagina in pdf:
        texto = pagina.get_textpage()
        for i in range(texto.count_chars()):
            fuente = ctypes.create_string_buffer(200)
            pdfium_c.FPDFText_GetFontInfo(texto, i, fuente, 200, ctypes.c_int())
            if fuente.value.decode() in sin_incluir:
                letras_sin_incluir.add(chr(pdfium_c.FPDFText_GetUnicode(texto, i)))
        tipos = sorted({o.type for o in pagina.get_objects()})
        paginas.append({"texto": texto.get_text_range(), "tipos": tipos, "tamano": [round(x) for x in pagina.get_size()]})
    return {
        "paginas": paginas,
        "metadatos": pdf.get_metadata_dict(),
        # Cada fuente tiene que llevar adentro sus letras (FontFile2) y la tabla que dice qué carácter es cada una (ToUnicode)
        "letras_sin_incluir": sorted(letras_sin_incluir),
        "embebidas": len(re.findall(rb"/FontFile2 ", crudo)),
        "unicode": len(re.findall(rb"/ToUnicode ", crudo)),
    }


def leer_docx(ruta):
    with zipfile.ZipFile(ruta) as z:
        nombres = z.namelist()
        documento = ElementTree.fromstring(z.read("word/document.xml"))
        propiedades = ElementTree.fromstring(z.read("docProps/core.xml"))
    parrafos = []
    for p in documento.iter(f"{W}p"):
        estilo = p.find(f"{W}pPr/{W}pStyle")
        parrafos.append(
            {
                "texto": "".join(t.text or "" for t in p.iter(f"{W}t")),
                "estilo": estilo.get(f"{W}val") if estilo is not None else "",
                "vineta": p.find(f"{W}pPr/{W}numPr") is not None,
            }
        )
    etiquetas = {e.tag.split("}")[1] for e in documento.iter()}
    return {
        "parrafos": parrafos,
        "raro": sorted(etiquetas & {"tbl", "drawing", "pict", "txbxContent", "cols", "headerReference", "footerReference"}),
        "archivos_raros": sorted(n for n in nombres if re.search(r"header|footer|media/", n)),
        "fuentes": sorted({v for e in documento.iter(f"{W}rFonts") for v in e.attrib.values()}),
        "metadatos": {
            e.tag.split("}")[1]: e.text or "" for e in propiedades if e.tag.split("}")[1] in ("title", "subject", "creator", "keywords")
        },
    }


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(leer_pdf(sys.argv[1]) if sys.argv[1].endswith(".pdf") else leer_docx(sys.argv[1]), ensure_ascii=False))
