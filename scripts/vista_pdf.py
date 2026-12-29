"""Vista previa del PDF para la página: una imagen PNG por página.

La página de n8n corre en un sandbox donde el navegador no muestra PDF embebidos,
así que se muestran las páginas como imágenes.

Uso: python vista_pdf.py cv.pdf
Crea cv_p1.png, cv_p2.png... al lado del PDF e imprime "PAGINAS: n".
Si falta pypdfium2 no falla: avisa y sale con código 0 (no hay vista previa, el resto sigue).
"""

import sys
from pathlib import Path

ESCALA = 1.6  # unos 130 ppp: se lee bien en pantalla y pesa poco


def main():
    if len(sys.argv) < 2:
        print("Uso: vista_pdf.py archivo.pdf", file=sys.stderr)
        return 1
    pdf = Path(sys.argv[1])
    try:
        import pypdfium2 as pdfium
    except ImportError:
        print("Sin vista previa: falta pypdfium2 (python -m pip install --user pypdfium2).")
        print("PAGINAS: 0")
        return 0
    doc = pdfium.PdfDocument(str(pdf))
    try:
        n = len(doc)
        for i in range(n):
            pagina = doc[i]
            imagen = pagina.render(scale=ESCALA).to_pil()
            imagen.save(pdf.with_name(f"{pdf.stem}_p{i + 1}.png"), optimize=True)
            pagina.close()
    finally:
        doc.close()
    print(f"PAGINAS: {n}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
