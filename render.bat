@echo off
setlocal
rem Genera PDF y DOCX desde cv.json. Lo llama el nodo "Generar PDF y DOCX" de n8n.
rem Uso: render.bat cv.json salida.pdf salida.docx
rem Además deja salida_p1.png, salida_p2.png... (vista previa) e imprime PAGINAS: n
set "DIR=%~dp0"
set "PY="
if exist "%DIR%python_path.txt" set /p PY=<"%DIR%python_path.txt"
if not defined PY set PY=py -3
%PY% "%DIR%scripts\render_pdf.py" %1 %2
if errorlevel 1 exit /b 1
node "%DIR%scripts\render_docx.js" %1 %3
if errorlevel 1 exit /b 1
rem Vista previa para la página (PNG por página). Si falla, el PDF y el DOCX ya están: no se corta.
%PY% "%DIR%scripts\vista_pdf.py" %2
exit /b 0
