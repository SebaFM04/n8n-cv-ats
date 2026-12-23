@echo off
setlocal
rem Convierte un CV en Markdown a PDF y DOCX aptos para ATS, sin n8n y sin IA.
rem Uso: arrastra el archivo .md sobre este .bat, o: convertir_md.bat "C:\ruta\mi_cv.md"
if "%~1"=="" (
  node "%~dp0scripts\textos_node.js" ventana.arrastrar
  pause
  exit /b 1
)
set "DIR=%~dp0"
set "SAL=%~dpn1"
set "TMPJ=%TEMP%\cv_md_%RANDOM%%RANDOM%.json"
node "%DIR%scripts\md_a_cvjson.js" "%~1" "%TMPJ%"
if errorlevel 1 goto error
call "%DIR%render.bat" "%TMPJ%" "%SAL%.pdf" "%SAL%.docx"
if errorlevel 1 goto error
del "%TMPJ%" >nul 2>&1
echo.
node "%DIR%scripts\textos_node.js" ventana.convertido
echo   "%SAL%.pdf"
echo   "%SAL%.docx"
pause
exit /b 0
:error
del "%TMPJ%" >nul 2>&1
echo.
node "%DIR%scripts\textos_node.js" ventana.error
pause
exit /b 1
