"""Servidor falso de la API de Claude para probar el flow sin gastar.
Uso: python pruebas/mock_claude.py   (escucha en http://127.0.0.1:9999)
- POST /v1/messages -> devuelve pruebas/respuesta_claude_local.json si existe (no se sube a git),
  si no, pruebas/respuesta_claude_ejemplo.json (armada con cv_ejemplo.md)
  (trae "Go" y "MCP" inventados a propósito: el informe tiene que marcarlos)
- GET /oferta -> devuelve pruebas/oferta.html si existe (para probar el modo URL)
Guarda el último pedido recibido en pruebas/ultimo_pedido.json.
"""

import http.server
import json
from pathlib import Path

D = Path(__file__).parent


class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        (D / "ultimo_pedido.json").write_text(
            json.dumps({"headers": dict(self.headers), "body": body}, ensure_ascii=False), encoding="utf-8"
        )
        local = D / "respuesta_claude_local.json"
        data = (local if local.exists() else D / "respuesta_claude_ejemplo.json").read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        f = D / "oferta.html"
        data = f.read_bytes() if f.exists() else b"<html><body>Sin oferta de prueba</body></html>"
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(data)


print("Mock de Claude en http://127.0.0.1:9999")
http.server.HTTPServer(("127.0.0.1", 9999), H).serve_forever()
