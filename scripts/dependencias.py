"""Dice si las librerías de requirements.txt están instaladas con la versión probada.
Sale con 0 si está todo, 1 si falta algo o la versión es otra, 2 si falta reportlab (sin eso no hay PDF).
Imprime por stdout y nunca por stderr: PowerShell 5.1 toma lo que llega por stderr como un error que corta el script.
"""

import sys
from importlib import metadata
from pathlib import Path

from textos import t

codigo = 0
for linea in (Path(__file__).resolve().parent.parent / "requirements.txt").read_text(encoding="utf-8").splitlines():
    linea = linea.split("#")[0].strip()
    if "==" not in linea:
        continue
    nombre, version = (x.strip() for x in linea.split("==", 1))
    try:
        instalada = metadata.version(nombre)
    except metadata.PackageNotFoundError:
        print(t("dependencias.falta", nombre=nombre, version=version))
        codigo = 2 if nombre == "reportlab" or codigo == 2 else 1
        continue
    if instalada != version:
        print(t("dependencias.otra", nombre=nombre, instalada=instalada, version=version))
        codigo = max(codigo, 1)
sys.exit(codigo)
