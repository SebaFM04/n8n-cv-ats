"""Arma workflow_cv_ats.json a partir de los .js de los nodos Code.
Uso: python assemble.py salida.json [url_api_anthropic]
La ruta del proyecto (__CARPETA_PROYECTO__) se completa con la carpeta donde está este repo.
"""
import json
import re
import sys
import uuid
from pathlib import Path

B = Path(__file__).parent
out = sys.argv[1]
anthropic_url = sys.argv[2] if len(sys.argv) > 2 else "https://api.anthropic.com/v1/messages"
proyecto = B.parent.resolve().as_posix()

parser = re.sub(r"\nif \(typeof module.*\n?$", "\n", (B.parent / "scripts" / "md_parser.js").read_text(encoding="utf-8"))
helpers = (B / "comandos.js").read_text(encoding="utf-8")
detector = re.sub(r"\nif \(typeof module.*\n?$", "\n", (B.parent / "scripts" / "ats_detector.js").read_text(encoding="utf-8"))


def code(f):
    s = (B / f).read_text(encoding="utf-8")
    s = s.replace("__CARPETA_PROYECTO__", proyecto)
    return s.replace("/*PARSER*/", parser.strip()).replace("/*COMANDOS*/", helpers.strip()).replace("/*ATS*/", detector.strip())


U = "$('Unificar').first().json"
x = iter(range(0, 100000, 240))


def node(name, type_, version, params, y=0, **extra):
    n = {"parameters": params, "id": str(uuid.uuid4()), "name": name, "type": type_,
         "typeVersion": version, "position": [next(x), y]}
    n.update(extra)
    return n


def code_node(name, f, y=0):
    return node(name, "n8n-nodes-base.code", 2, {"jsCode": code(f)}, y)


form = node("Formulario", "n8n-nodes-base.formTrigger", 2.7, {
    "formTitle": "CV para postulaciones",
    "formDescription": "Adaptá tu CV a una oferta o convertí tu CV en Markdown a PDF apto para ATS. Si no subís un CV, se usa cv_maestro.md.",
    "formFields": {"values": [
        {"fieldLabel": "Qué querés hacer", "fieldName": "modo", "fieldType": "radio", "requiredField": True,
         "defaultValue": "Adaptar mi CV a una oferta",
         "fieldOptions": {"values": [{"option": "Adaptar mi CV a una oferta"}, {"option": "Solo convertir mi CV .md a PDF"}]}},
        {"fieldLabel": "URL de la oferta", "fieldName": "url", "placeholder": "https://..."},
        {"fieldLabel": "Archivo HTML de la oferta", "fieldName": "archivo", "fieldType": "file",
         "multipleFiles": False, "acceptFileTypes": ".htm,.html"},
        {"fieldLabel": "Tu CV en Markdown (opcional)", "fieldName": "cv_md", "fieldType": "file",
         "multipleFiles": False, "acceptFileTypes": ".md,.markdown,.txt"},
        {"fieldLabel": "Notas para la IA", "fieldName": "notas", "fieldType": "textarea",
         "placeholder": "Opcional. Ej: es full time, priorizá el backend."},
    ]},
    "responseMode": "lastNode",
    "options": {"path": "cv-ats", "buttonLabel": "Generar CV", "appendAttribution": False},
}, webhookId=str(uuid.uuid4()))

entradas = code_node("Obtener entradas", "01_entradas.js")
leer = node("Leer cv_maestro.md", "n8n-nodes-base.readWriteFile", 1.1, {
    "operation": "read", "fileSelector": "={{ $json.proyecto }}/cv_maestro.md", "options": {}})
fuente = code_node("Preparar CV fuente", "02_fuente.js")
si = node("¿Adaptar a una oferta?", "n8n-nodes-base.if", 2.2, {
    "conditions": {
        "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 2},
        "conditions": [{"id": str(uuid.uuid4()), "leftValue": "={{ $json.modo }}", "rightValue": "adaptar",
                        "operator": {"type": "string", "operation": "equals"}}],
        "combinator": "and"},
    "options": {}})
pos_if = next(x)
ats = code_node("Detectar ATS y extraer oferta", "03_ats.js", -120)
prompt = code_node("Armar pedido a Claude", "04_prompt.js", -120)
claude = node("Claude API", "n8n-nodes-base.httpRequest", 4.2, {
    "method": "POST", "url": anthropic_url,
    "authentication": "genericCredentialType", "genericAuthType": "httpHeaderAuth",
    "sendHeaders": True,
    "headerParameters": {"parameters": [{"name": "anthropic-version", "value": "2023-06-01"}]},
    "sendBody": True, "specifyBody": "json", "jsonBody": "={{ JSON.stringify($json.body) }}",
    "options": {"timeout": 300000},
}, -120, credentials={"httpHeaderAuth": {"id": "anthropicHeaderAuth", "name": "Anthropic API"}},
    retryOnFail=True, maxTries=2, waitBetweenTries=5000)
validar = code_node("Validar respuesta de Claude", "05_validar.js", -120)
convertir = code_node("Convertir MD sin cambios", "06_convertir.js", 120)
convertir["position"] = [ats["position"][0], 120]
unificar = node("Unificar", "n8n-nodes-base.code", 2, {"jsCode": "// Junta las dos ramas (adaptar o convertir)\nreturn $input.all();"})
mkdir = node("Crear carpeta de salida", "n8n-nodes-base.executeCommand", 1,
             {"executeOnce": True, "command": "={{ " + U + ".comandoMkdir }}"})
archivos = code_node("Preparar archivos", "08_archivos.js")
guardar = node("Guardar cv.json e informe.md", "n8n-nodes-base.readWriteFile", 1.1, {
    "operation": "write", "fileName": "={{ $json.ruta }}", "dataPropertyName": "data", "options": {}})
render = node("Generar PDF y DOCX", "n8n-nodes-base.executeCommand", 1,
              {"executeOnce": True, "command": "={{ " + U + ".comando }}"})
listo = node("Listo", "n8n-nodes-base.form", 2.6, {
    "operation": "completion", "respondWith": "text", "completionTitle": "CV listo",
    "completionMessage": "={{ " + U + ".mensaje }}", "options": {"appendAttribution": False},
}, webhookId=str(uuid.uuid4()))

nodes = [form, entradas, leer, fuente, si, ats, prompt, claude, validar, convertir, unificar, mkdir, archivos, guardar, render, listo]


def link(*names):
    return [[{"node": n, "type": "main", "index": 0}] for n in names]


conn = {}
for a, b in [(form, entradas), (entradas, leer), (leer, fuente), (fuente, si), (ats, prompt), (prompt, claude),
             (claude, validar), (validar, unificar), (convertir, unificar), (unificar, mkdir), (mkdir, archivos),
             (archivos, guardar), (guardar, render), (render, listo)]:
    conn[a["name"]] = {"main": link(b["name"])}
conn[si["name"]] = {"main": link(ats["name"], convertir["name"])}

wf = {"id": "cvAtsWorkflow001", "name": "CV adaptado a ATS", "nodes": nodes, "connections": conn,
      "settings": {"executionOrder": "v1"}, "pinData": {}}
Path(out).write_text(json.dumps(wf, ensure_ascii=False, indent=2), encoding="utf-8")
print("ok", out, len(nodes), "nodos")
