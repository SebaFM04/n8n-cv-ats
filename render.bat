@echo off
setlocal
rem Genera PDF y DOCX desde cv.json. Lo llama el nodo "Generar PDF y DOCX" de n8n.
rem Uso: render.bat cv.json salida.pdf salida.docx
set "DIR=%~dp0"
set "PY="
if exist "%DIR%python_path.txt" set /p PY=<"%DIR%python_path.txt"
if not defined PY set PY=py -3
%PY% "%DIR%scripts\render_pdf.py" %1 %2
if errorlevel 1 exit /b 1
node "%DIR%scripts\render_docx.js" %1 %3
if errorlevel 1 exit /b 1
