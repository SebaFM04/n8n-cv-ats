@echo off
setlocal
rem Convierte un CV en Markdown a PDF y DOCX aptos para ATS, sin n8n y sin IA.
rem Uso: arrastra el archivo .md sobre este .bat, o: convertir_md.bat "C:\ruta\mi_cv.md"
if "%~1"=="" (
  echo Arrastra un archivo .md sobre convertir_md.bat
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
echo Listo: "%SAL%.pdf" y "%SAL%.docx"
pause
exit /b 0
:error
del "%TMPJ%" >nul 2>&1
echo.
echo Hubo un error. Revisa el mensaje de arriba.
pause
exit /b 1
