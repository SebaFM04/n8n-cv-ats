@echo off
rem Abre el programa en una ventana minimizada, sin abrir otra pestana: la pagina ya se ve en el panel de la extension.
if not "%~1"=="ventana" (
  start "CV para postulaciones" /min cmd /c ""%~f0" ventana"
  exit /b
)
set "CV_SIN_PAGINA=1"
rem Mientras esto corre, el archivo queda tomado (ver abrir_programa.js)
9>"%TEMP%\cv-postulaciones-abriendo.lock" call "%~dp0..\..\iniciar_n8n.bat"
echo.
echo  El programa se cerro. Si no lo cerraste vos, el motivo esta mas arriba.
pause
