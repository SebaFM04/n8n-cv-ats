"""Textos en el idioma pedido, de idiomas/. Lo que falta sale en inglés y, si no, en español (igual que scripts/textos.js)."""

import json
import os
import re
import sys
from pathlib import Path

CARPETA = Path(__file__).resolve().parent.parent / "idiomas"


def t(clave, **datos):
    # --idioma lo pasa el flujo; CV_IDIOMA, el instalador y el actualizador
    pedido = sys.argv[sys.argv.index("--idioma") + 1] if "--idioma" in sys.argv[:-1] else os.environ.get("CV_IDIOMA", "es")
    for idioma in (pedido if re.fullmatch(r"[a-z]{2,3}(-[A-Za-z0-9]{2,8})?", pedido) else "es", "en", "es"):
        try:
            texto = json.loads((CARPETA / f"{idioma}.json").read_text(encoding="utf-8-sig")).get(clave)
        except (OSError, ValueError):
            continue
        if texto:
            return re.sub(r"\{(\w+)\}", lambda m: str(datos.get(m.group(1), m.group(0))), texto)
    return clave
