@echo off
setlocal
rem Pasa un CV (.md, .txt, .tex, .docx o .pdf) al Markdown del proyecto, sin IA. Lo llama el nodo "Convertir a Markdown" de n8n.
rem Uso: importar.bat archivo [idioma]   (imprime JSON y borra el archivo, que es una copia en importados\)
set "DIR=%~dp0"
set "PY="
if exist "%DIR%python_path.txt" set /p PY=<"%DIR%python_path.txt"
if not defined PY set PY=py -3
%PY% "%DIR%scripts\importar_cv.py" %1 --borrar --idioma %2
exit /b 0
