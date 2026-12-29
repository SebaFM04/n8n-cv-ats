"""Arma workflow_cv_ats.json a partir de los .js de los nodos Code.
Uso: python assemble.py salida.json [url_api_anthropic]
La ruta del proyecto (__CARPETA_PROYECTO__) se completa con la carpeta donde está este repo.
"""

import hashlib
import itertools
import json
import re
import secrets
import sys
import uuid
from pathlib import Path

B = Path(__file__).parent
out = sys.argv[1]
anthropic_url = sys.argv[2] if len(sys.argv) > 2 else "https://api.anthropic.com/v1/messages"
proyecto = B.parent.resolve().as_posix()
# Los ids salen siempre iguales: así el mismo código arma el mismo flow, y se nota cuándo cambió (ver "huella")
numeros = itertools.count()


def nuevo_id():
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"n8n-cv-ats/{next(numeros)}"))


def modulo(nombre):
    """Código de scripts/<nombre>, sin la línea que lo exporta para Node ni la que trae comunes.js, que en el nodo va aparte."""
    codigo = (B.parent / "scripts" / nombre).read_text(encoding="utf-8")
    codigo = re.sub(r"^const \{.*\} = require\('\./comunes\.js'\);\n", "", codigo, flags=re.M)
    return re.sub(r"\nif \(typeof module.*\n?$", "\n", codigo).strip()


# Clave local de esta PC: se crea una vez y no va a git (ver token.js)
archivo_token = B.parent / "token_local.txt"
if not archivo_token.exists() or len(archivo_token.read_text(encoding="utf-8").strip()) < 16:
    archivo_token.write_text(secrets.token_hex(16), encoding="utf-8")
token = (B / "token.js").read_text(encoding="utf-8").replace("__TOKEN_LOCAL__", archivo_token.read_text(encoding="utf-8").strip())
# Módulos que se pegan en los nodos: donde el código dice /*NOMBRE*/ va el archivo. Para sumar uno alcanza con agregarlo acá
MODULOS = {
    # Va antes que los demás en el nodo: varios lo usan
    "COMUNES": modulo("comunes.js"),
    "PARSER": modulo("md_parser.js"),
    # Los nodos que generan archivos también pasan cv.json a MD, TXT y TeX
    "COMANDOS": (B / "comandos.js").read_text(encoding="utf-8") + "\n" + modulo("cv_a_texto.js"),
    "ATS": modulo("ats_detector.js"),
    "TEXTO_OFERTA": modulo("texto_oferta.js"),
    "COBERTURA": modulo("cobertura.js"),
    "IDIOMA": modulo("idioma.js"),
    "VALIDADOR": modulo("validador.js"),
    "TOKEN": token,
}


# Traducciones: un archivo por idioma. A cada nodo le tocan solo las claves que nombra su código: enteras ('error.url')
# o por el comienzo, cuando el final se arma al correr (`perfil.${p}.nombre`)
CATALOGOS = {}
for archivo in sorted((B.parent / "idiomas").glob("*.json")):
    if re.fullmatch(r"[a-z]{2,3}(-[A-Za-z0-9]{2,8})?", archivo.stem):
        try:
            CATALOGOS[archivo.stem] = json.loads(archivo.read_text(encoding="utf-8-sig"))
        except ValueError as e:
            print(f"idiomas/{archivo.name} tiene un error y queda afuera: {e}", file=sys.stderr)
textos_lib = modulo("textos.js")
textos_nodo = (B / "textos.js").read_text(encoding="utf-8")


def claves_de(codigo):
    enteras = set(re.findall(r"'([\w.-]+)'", codigo)) | {"_idioma"}
    comienzos = tuple(set(re.findall(r"`([\w-]+\.)[\w.]*\$\{", codigo)))
    return {k for c in CATALOGOS.values() for k in c if k.split("#")[0] in enteras or (comienzos and k.startswith(comienzos))}


def con_textos(s):
    if "/*TEXTOS*/" not in s:
        return s
    claves = claves_de(s)
    catalogos = {i: {k: v for k, v in c.items() if k in claves} for i, c in CATALOGOS.items()}
    return s.replace(
        "/*TEXTOS*/",
        textos_nodo.replace("/*TEXTOS_LIB*/", textos_lib.strip())
        .replace("/*CATALOGOS*/", json.dumps(catalogos, ensure_ascii=False))
        .strip(),
    )


def code(f):
    s = (B / f).read_text(encoding="utf-8")
    s = s.replace("__CARPETA_PROYECTO__", proyecto)
    for nombre, contenido in MODULOS.items():
        s = s.replace(f"/*{nombre}*/", contenido.strip())
    return con_textos(s)


U = "$('Unificar').first().json"
x = iter(range(0, 100000, 240))


def node(name, type_, version, params, y=0, **extra):
    n = {"parameters": params, "id": nuevo_id(), "name": name, "type": type_, "typeVersion": version, "position": [next(x), y]}
    n.update(extra)
    return n


def code_node(name, f, y=0):
    return node(name, "n8n-nodes-base.code", 2, {"jsCode": code(f)}, y)


def webhook(name, method, path, y=0, options=None):
    return node(
        name,
        "n8n-nodes-base.webhook",
        2,
        {"httpMethod": method, "path": path, "responseMode": "responseNode", "options": options or {}},
        y,
        webhookId=nuevo_id(),
    )


def responder_json(name, expr, y=0):
    return node(
        name,
        "n8n-nodes-base.respondToWebhook",
        1.1,
        {"respondWith": "json", "responseBody": "={{ JSON.stringify(" + expr + ") }}", "options": {}},
        y,
    )


def leer(name, ruta, y=0):
    return node(name, "n8n-nodes-base.readWriteFile", 1.1, {"operation": "read", "fileSelector": ruta, "options": {}}, y)


def responder_binario(name, headers, y=0):
    return node(
        name,
        "n8n-nodes-base.respondToWebhook",
        1.1,
        {
            "respondWith": "binary",
            "inputDataFieldName": "data",
            "options": {"responseHeaders": {"entries": [{"name": k, "value": v} for k, v in headers]}},
        },
        y,
    )


# Página web: GET /webhook/cv
# allowedOrigins: que otra web no pueda leer la página, que lleva la clave local
pagina = webhook("Página web", "GET", "cv", -480, {"allowedOrigins": "http://localhost:5678"})
# Trae también los textos de cada idioma y el tema y el idioma elegidos. Si no hay preferencias.json, llega el resto
leer_pagina = leer(
    "Leer página",
    proyecto + "/{web/*.html,web/*.css,web/*.js,scripts/textos.js,scripts/comunes.js,idiomas/*.json,preferencias.json}",
    -480,
)
preparar_pagina = code_node("Preparar página", "19_pagina.js", -480)
resp_pagina = responder_binario("Mostrar página", [("Content-Type", "text/html; charset=utf-8"), ("Cache-Control", "no-store")], -480)
x = iter(range(0, 100000, 240))

# Descargas: GET /webhook/cv/archivo?carpeta=...&nombre=...
archivo = webhook("Pedido de archivo", "GET", "cv/archivo", -300)
validar_archivo = code_node("Validar archivo pedido", "07_archivo.js", -300)
leer_archivo = leer("Leer archivo", "={{ $json.ruta }}", -300)
resp_archivo = responder_binario(
    "Descargar archivo",
    [
        ("Content-Type", "={{ $('Validar archivo pedido').first().json.tipo }}"),
        (
            "Content-Disposition",
            "={{ $('Validar archivo pedido').first().json.disposicion }}; filename=\"{{ $('Validar archivo pedido').first().json.nombre }}\"",
        ),
    ],
    -300,
)
x = iter(range(0, 100000, 240))

# Editor del CV maestro: GET /webhook/cv/maestro lee, POST /webhook/cv/maestro (multipart: md) guarda
maestro_get = webhook("Pedido del CV maestro", "GET", "cv/maestro", -660)
leer_maestro = leer("Leer CV maestro", proyecto + "/cv_maestro.md", -660)
leer_ejemplo = leer("Leer CV de ejemplo", proyecto + "/cv_ejemplo.md", -780)
maestro_json = code_node("CV para el editor", "12_maestro_leer.js", -660)
resp_maestro = responder_json("Mandar CV al editor", "$json", -660)
x = iter(range(0, 100000, 240))
maestro_post = webhook("Guardar CV maestro", "POST", "cv/maestro", -900)
validar_maestro = code_node("Validar CV nuevo", "13_maestro_validar.js", -900)
respaldar = node(
    "Respaldar CV anterior",
    "n8n-nodes-base.executeCommand",
    1,
    {"executeOnce": True, "command": "={{ $('Validar CV nuevo').first().json.comando }}"},
    -900,
)
archivo_maestro = code_node("Preparar cv_maestro.md", "14_maestro_archivo.js", -900)
escribir_maestro = node(
    "Escribir cv_maestro.md",
    "n8n-nodes-base.readWriteFile",
    1.1,
    {"operation": "write", "fileName": "={{ $json.ruta }}", "dataPropertyName": "data", "options": {}},
    -900,
)
resp_guardado = responder_json("Responder guardado", "{ ok: true, respaldo: $('Preparar cv_maestro.md').first().json.respaldo }", -900)
x = iter(range(0, 100000, 240))

# Lista propia de ATS: GET /webhook/cv/ats la devuelve, POST /webhook/cv/ats (multipart: accion, nombre, dominio, tips) la cambia
ats_get = webhook("Pedido de la lista de ATS", "GET", "cv/ats", -1140)
leer_lista_get = leer("Leer ATS propios (lista)", proyecto + "/ats_propios.json", -1140)
lista_ats = code_node("Lista de ATS", "15_lista_ats.js", -1140)
resp_lista = responder_json("Mandar lista de ATS", "$json", -1140)
x = iter(range(0, 100000, 240))
ats_post = webhook("Pedido de mi lista de ATS", "POST", "cv/ats", -1380)
leer_lista_post = leer("Leer ATS propios (cambiar)", proyecto + "/ats_propios.json", -1380)
agregar_ats = code_node("Actualizar mi lista de ATS", "10_agregar_ats.js", -1380)
escribir_ats = node(
    "Escribir ats_propios.json",
    "n8n-nodes-base.readWriteFile",
    1.1,
    {"operation": "write", "fileName": "={{ $json.ruta }}", "dataPropertyName": "data", "options": {}},
    -1380,
)
resp_ats = responder_json(
    "Responder lista de ATS",
    "{ ok: true, mensaje: $('Actualizar mi lista de ATS').first().json.mensaje, propios: $('Actualizar mi lista de ATS').first().json.propios }",
    -1380,
)
x = iter(range(0, 100000, 240))

# Importar un CV sin IA: POST /webhook/cv/importar (multipart: archivo .md, .txt, .tex, .docx o .pdf) -> { ok, md, texto, avisos }
importar = webhook("Pedido de importar CV", "POST", "cv/importar", -1620)
validar_importar = code_node("Validar CV a importar", "16_importar.js", -1620)
mkdir_importar = node(
    "Crear carpeta importados",
    "n8n-nodes-base.executeCommand",
    1,
    {"executeOnce": True, "command": "={{ $('Validar CV a importar').first().json.comandoMkdir }}"},
    -1620,
)
archivo_importar = node(
    "Preparar copia del CV",
    "n8n-nodes-base.code",
    2,
    {
        "jsCode": "// Execute Command descarta los ítems: se vuelve a tomar el archivo subido\nconst v = $('Validar CV a importar').first();\n"
        "return [{ json: { ruta: v.json.ruta }, binary: v.binary }];"
    },
    -1620,
)
escribir_importar = node(
    "Guardar copia del CV",
    "n8n-nodes-base.readWriteFile",
    1.1,
    {"operation": "write", "fileName": "={{ $json.ruta }}", "dataPropertyName": "data", "options": {}},
    -1620,
)
correr_importar = node(
    "Convertir a Markdown",
    "n8n-nodes-base.executeCommand",
    1,
    {"executeOnce": True, "command": "={{ $('Validar CV a importar').first().json.comando }}"},
    -1620,
)
leer_importado = code_node("CV importado", "18_importado.js", -1620)
resp_importado = responder_json("Mandar CV importado", "$json", -1620)
x = iter(range(0, 100000, 240))

# Tema e idioma de la página: POST /webhook/cv/tema (multipart: tema, idioma)
tema_post = webhook("Elegir el tema", "POST", "cv/tema", -2100)
validar_tema = code_node("Validar tema", "22_tema.js", -2100)
escribir_tema = node(
    "Escribir preferencias.json",
    "n8n-nodes-base.readWriteFile",
    1.1,
    {"operation": "write", "fileName": "={{ $json.ruta }}", "dataPropertyName": "data", "options": {}},
    -2100,
)
resp_tema = responder_json("Responder tema", "{ ok: true, tema: $('Validar tema').first().json.tema }", -2100)
x = iter(range(0, 100000, 240))

# Mis postulaciones: GET las lista, POST (multipart: carpeta, estado) cambia una. Los dos comparten los nodos
postu_get = webhook("Pedido de mis postulaciones", "GET", "cv/postulaciones", -1860)
postu_post = webhook("Cambiar una postulación", "POST", "cv/postulaciones", -1980)
validar_postu = code_node("Validar postulación", "20_postulaciones.js", -1860)
correr_postu = node(
    "Leer postulaciones", "n8n-nodes-base.executeCommand", 1, {"executeOnce": True, "command": "={{ $json.comando }}"}, -1860
)
leer_postu = code_node("Lista de postulaciones", "21_postulaciones_leer.js", -1860)
resp_postu = responder_json("Mandar postulaciones", "$json", -1860)
x = iter(range(0, 100000, 240))

# Procesar: POST /webhook/cv/procesar (multipart: modo, url, notas, archivos)
procesar = webhook("Pedido de la página", "POST", "cv/procesar")
entradas = code_node("Obtener entradas", "01_entradas.js")
# Sin página subida: baja la oferta de la URL (directo o con el navegador sin ventana)
hay_descarga = node(
    "¿Descargar la oferta?",
    "n8n-nodes-base.if",
    2.2,
    {
        "conditions": {
            "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 2},
            "conditions": [
                {
                    "id": nuevo_id(),
                    "leftValue": "={{ $json.comandoDescarga }}",
                    "rightValue": "",
                    "operator": {"type": "string", "operation": "notEquals"},
                }
            ],
            "combinator": "and",
        },
        "options": {},
    },
)
descargar = node(
    "Descargar oferta",
    "n8n-nodes-base.executeCommand",
    1,
    {"executeOnce": True, "command": "={{ $('Obtener entradas').first().json.comandoDescarga }}"},
    -180,
)
descargada = code_node("Oferta descargada", "11_descarga.js", -180)
leer_cv = leer("Leer cv_maestro.md", "={{ $json.proyecto }}/cv_maestro.md")
fuente = code_node("Preparar CV fuente", "02_fuente.js")
# Traducir el CV entero u ordenar un CV importado (sin oferta): va directo a "Armar pedido a Claude"
traducir = node(
    "¿Sin oferta con Claude?",
    "n8n-nodes-base.if",
    2.2,
    {
        "conditions": {
            "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 2},
            "conditions": [
                {
                    "id": nuevo_id(),
                    "leftValue": "={{ ['traducir', 'ordenar'].includes($('Obtener entradas').first().json.modo) ? 'si' : 'no' }}",
                    "rightValue": "si",
                    "operator": {"type": "string", "operation": "equals"},
                }
            ],
            "combinator": "and",
        },
        "options": {},
    },
)
si = node(
    "¿Hay oferta?",
    "n8n-nodes-base.if",
    2.2,
    {
        "conditions": {
            "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 2},
            "conditions": [
                {
                    "id": nuevo_id(),
                    "leftValue": "={{ ['convertir', 'regenerar'].includes($('Obtener entradas').first().json.modo) ? 'no' : 'si' }}",
                    "rightValue": "si",
                    "operator": {"type": "string", "operation": "equals"},
                }
            ],
            "combinator": "and",
        },
        "options": {},
    },
)
pos_if = next(x)
# Lista propia de ATS: si el archivo no existe, la salida de error sigue igual hacia "Detectar ATS"
leer_propios = leer("Leer ATS propios", "={{ $('Obtener entradas').first().json.proyecto }}/ats_propios.json", -120)
ats = code_node("Detectar ATS y extraer oferta", "03_ats.js", -120)
solo = node(
    "¿Solo detectar?",
    "n8n-nodes-base.if",
    2.2,
    {
        "conditions": {
            "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 2},
            "conditions": [
                {
                    "id": nuevo_id(),
                    "leftValue": "={{ $('Obtener entradas').first().json.modo }}",
                    "rightValue": "detectar",
                    "operator": {"type": "string", "operation": "equals"},
                }
            ],
            "combinator": "and",
        },
        "options": {},
    },
    -120,
)
resp_deteccion = responder_json("Responder detección", "$json.respuesta", -240)
resp_deteccion["position"] = [solo["position"][0] + 240, -300]
prompt = code_node("Armar pedido a Claude", "04_prompt.js", -120)
claude = node(
    "Claude API",
    "n8n-nodes-base.httpRequest",
    4.2,
    {
        "method": "POST",
        "url": anthropic_url,
        "authentication": "genericCredentialType",
        "genericAuthType": "httpHeaderAuth",
        "sendHeaders": True,
        "headerParameters": {"parameters": [{"name": "anthropic-version", "value": "2023-06-01"}]},
        "sendBody": True,
        "specifyBody": "json",
        "jsonBody": "={{ JSON.stringify($json.body) }}",
        "options": {"timeout": 600000},
    },
    -120,
    credentials={"httpHeaderAuth": {"id": "anthropicHeaderAuth", "name": "Anthropic API"}},
    retryOnFail=True,
    maxTries=2,
    waitBetweenTries=5000,
)
# Claude Code (suscripción): guarda el pedido, corre claude -p y deja la respuesta con el formato de la API
con_cc = node(
    "¿Con Claude Code?",
    "n8n-nodes-base.if",
    2.2,
    {
        "conditions": {
            "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 2},
            "conditions": [
                {
                    "id": nuevo_id(),
                    "leftValue": "={{ $json.motor }}",
                    "rightValue": "claude_code",
                    "operator": {"type": "string", "operation": "equals"},
                }
            ],
            "combinator": "and",
        },
        "options": {},
    },
    -120,
)
guardar_pedido = node(
    "Guardar pedido para Claude Code",
    "n8n-nodes-base.readWriteFile",
    1.1,
    {"operation": "write", "fileName": "={{ $json.ruta }}", "dataPropertyName": "data", "options": {}},
    -300,
)
correr_cc = node(
    "Claude Code",
    "n8n-nodes-base.executeCommand",
    1,
    {"executeOnce": True, "command": "={{ $('Armar pedido a Claude').first().json.comando }}"},
    -300,
)
leer_cc = code_node("Leer respuesta de Claude Code", "09_claude_code.js", -300)
claude["position"] = [correr_cc["position"][0], -120]
validar = code_node("Validar respuesta de Claude", "05_validar.js", -120)
convertir = code_node("Convertir MD sin cambios", "06_convertir.js", 120)
convertir["position"] = [ats["position"][0], 120]
unificar = node("Unificar", "n8n-nodes-base.code", 2, {"jsCode": "// Junta las dos ramas (adaptar o convertir)\nreturn $input.all();"})
mkdir = node(
    "Crear carpeta de salida", "n8n-nodes-base.executeCommand", 1, {"executeOnce": True, "command": "={{ " + U + ".comandoMkdir }}"}
)
archivos = code_node("Preparar archivos", "08_archivos.js")
guardar = node(
    "Guardar cv.json e informe.md",
    "n8n-nodes-base.readWriteFile",
    1.1,
    {"operation": "write", "fileName": "={{ $json.ruta }}", "dataPropertyName": "data", "options": {}},
    # Escribe varios archivos: si uno falla sigue con los demás, y "Revisar archivos guardados" corta y avisa
    onError="continueRegularOutput",
)
guardados = code_node("Revisar archivos guardados", "23_guardados.js")
render = node("Generar PDF y DOCX", "n8n-nodes-base.executeCommand", 1, {"executeOnce": True, "command": "={{ " + U + ".comando }}"})
vista = code_node("Agregar vista previa", "17_vista.js")
listo = responder_json("Responder resultado", "$json.respuesta")
listo["executeOnce"] = True

# Si falla un paso, la página recibe el motivo en vez de "Error in workflow"
error_resp = node(
    "Responder error",
    "n8n-nodes-base.respondToWebhook",
    1.1,
    {
        "respondWith": "json",
        "responseBody": "={{ JSON.stringify({ ok: false, paso: $prevNode.name, message: String((typeof $json.error === 'string' ? $json.error"
        " : ($json.error && ($json.error.message || JSON.stringify($json.error)))) || 'Error').replace(/ \\[line \\d+\\]$/, '') }) }}",
        "options": {"responseCode": 500},
    },
    300,
)
error_resp["executeOnce"] = True
# Todos los que pueden fallar van acá (lo controla pruebas/verificar_workflow.js). Los que leen ats_propios.json tienen su propia salida
con_error = [
    leer_pagina,
    leer_archivo,
    leer_ejemplo,
    archivos,
    guardados,
    vista,
    prompt,
    unificar,
    validar_tema,
    escribir_tema,
    validar_postu,
    correr_postu,
    leer_postu,
    preparar_pagina,
    validar_archivo,
    maestro_json,
    lista_ats,
    validar_importar,
    mkdir_importar,
    archivo_importar,
    escribir_importar,
    correr_importar,
    leer_importado,
    agregar_ats,
    escribir_ats,
    leer_maestro,
    validar_maestro,
    respaldar,
    archivo_maestro,
    escribir_maestro,
    entradas,
    descargar,
    descargada,
    leer_cv,
    fuente,
    ats,
    claude,
    guardar_pedido,
    correr_cc,
    leer_cc,
    validar,
    convertir,
    mkdir,
    render,
]
for n in con_error:
    n["onError"] = "continueErrorOutput"

nodes = [
    tema_post,
    validar_tema,
    escribir_tema,
    resp_tema,
    postu_get,
    postu_post,
    validar_postu,
    correr_postu,
    leer_postu,
    resp_postu,
    pagina,
    leer_pagina,
    preparar_pagina,
    resp_pagina,
    importar,
    validar_importar,
    mkdir_importar,
    archivo_importar,
    escribir_importar,
    correr_importar,
    leer_importado,
    resp_importado,
    ats_get,
    leer_lista_get,
    lista_ats,
    resp_lista,
    ats_post,
    leer_lista_post,
    agregar_ats,
    escribir_ats,
    resp_ats,
    leer_propios,
    maestro_get,
    leer_maestro,
    leer_ejemplo,
    maestro_json,
    resp_maestro,
    maestro_post,
    validar_maestro,
    respaldar,
    archivo_maestro,
    escribir_maestro,
    resp_guardado,
    archivo,
    validar_archivo,
    leer_archivo,
    resp_archivo,
    procesar,
    entradas,
    hay_descarga,
    descargar,
    descargada,
    leer_cv,
    fuente,
    traducir,
    si,
    ats,
    solo,
    resp_deteccion,
    prompt,
    con_cc,
    guardar_pedido,
    correr_cc,
    leer_cc,
    claude,
    validar,
    convertir,
    unificar,
    mkdir,
    archivos,
    guardar,
    guardados,
    render,
    vista,
    listo,
    error_resp,
]


def link(*names):
    return [[{"node": n, "type": "main", "index": 0}] for n in names]


conn = {}
for a, b in [
    (tema_post, validar_tema),
    (validar_tema, escribir_tema),
    (escribir_tema, resp_tema),
    (postu_get, validar_postu),
    (postu_post, validar_postu),
    (validar_postu, correr_postu),
    (correr_postu, leer_postu),
    (leer_postu, resp_postu),
    (pagina, leer_pagina),
    (leer_pagina, preparar_pagina),
    (preparar_pagina, resp_pagina),
    (importar, validar_importar),
    (validar_importar, mkdir_importar),
    (mkdir_importar, archivo_importar),
    (archivo_importar, escribir_importar),
    (escribir_importar, correr_importar),
    (correr_importar, leer_importado),
    (leer_importado, resp_importado),
    (ats_get, leer_lista_get),
    (lista_ats, resp_lista),
    (ats_post, leer_lista_post),
    (agregar_ats, escribir_ats),
    (escribir_ats, resp_ats),
    (maestro_get, leer_maestro),
    (leer_maestro, maestro_json),
    (leer_ejemplo, maestro_json),
    (maestro_json, resp_maestro),
    (maestro_post, validar_maestro),
    (validar_maestro, respaldar),
    (respaldar, archivo_maestro),
    (archivo_maestro, escribir_maestro),
    (escribir_maestro, resp_guardado),
    (archivo, validar_archivo),
    (validar_archivo, leer_archivo),
    (leer_archivo, resp_archivo),
    (procesar, entradas),
    (entradas, hay_descarga),
    (descargar, descargada),
    (descargada, leer_cv),
    (leer_cv, fuente),
    (fuente, traducir),
    (ats, solo),
    (prompt, con_cc),
    (guardar_pedido, correr_cc),
    (correr_cc, leer_cc),
    (leer_cc, validar),
    (claude, validar),
    (validar, unificar),
    (convertir, unificar),
    (unificar, mkdir),
    (mkdir, archivos),
    (archivos, guardar),
    (guardar, guardados),
    (guardados, render),
    (render, vista),
    (vista, listo),
]:
    conn[a["name"]] = {"main": link(b["name"])}
conn[hay_descarga["name"]] = {"main": link(descargar["name"], leer_cv["name"])}
conn[traducir["name"]] = {"main": link(prompt["name"], si["name"])}
conn[si["name"]] = {"main": link(leer_propios["name"], convertir["name"])}
# Los tres lectores de la lista siguen igual si el archivo no existe (salida normal y de error al mismo nodo)
for lector, destino in [(leer_propios, ats), (leer_lista_get, lista_ats), (leer_lista_post, agregar_ats)]:
    lector["onError"] = "continueErrorOutput"
    conn[lector["name"]] = {"main": link(destino["name"], destino["name"])}
conn[solo["name"]] = {"main": link(resp_deteccion["name"], prompt["name"])}
conn[con_cc["name"]] = {"main": link(guardar_pedido["name"], claude["name"])}
for n in con_error:
    destino = leer_ejemplo if n is leer_maestro else error_resp
    conn[n["name"]]["main"].append([{"node": destino["name"], "type": "main", "index": 0}])

wf = {
    "id": "cvAtsWorkflow001",
    "name": "CV adaptado a ATS",
    "nodes": nodes,
    "connections": conn,
    # Sin historial de corridas: cada una dejaba el CV y la oferta copiados en la base de n8n. Los errores los muestra la página
    "settings": {
        "executionOrder": "v1",
        "saveDataSuccessExecution": "none",
        "saveDataErrorExecution": "none",
        "saveManualExecutions": False,
        "saveExecutionProgress": False,
    },
    "pinData": {},
}
# scripts/estado_n8n.js compara esta huella con la del flow que tiene cargado n8n
wf["meta"] = {"huella": hashlib.sha256(json.dumps(wf, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()}
Path(out).write_text(json.dumps(wf, ensure_ascii=False, indent=2), encoding="utf-8")
print("ok", out, len(nodes), "nodos")
