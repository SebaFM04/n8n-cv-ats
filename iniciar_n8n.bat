@echo off
chcp 65001 >nul
rem Arranca n8n con la configuracion que necesita el flow de CV.
set "PROJ=%~dp0"
set "PROJ=%PROJ:~0,-1%"
rem Habilita el nodo Execute Command (n8n 2.x lo trae apagado)
set "NODES_EXCLUDE=[]"
rem n8n solo puede leer y escribir archivos dentro de esta carpeta
set "N8N_RESTRICT_FILE_ACCESS_TO=%PROJ%"
set "N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS=false"
set "N8N_DIAGNOSTICS_ENABLED=false"
rem Solo se puede abrir desde esta PC: nadie de la red puede leer ni cambiar tu CV
set "N8N_LISTEN_ADDRESS=127.0.0.1"
rem Una oferta con un enlace falso no puede hacer que n8n abra direcciones de esta PC ni de la red local
set "N8N_SSRF_PROTECTION_ENABLED=true"
set "GENERIC_TIMEZONE=America/Argentina/Buenos_Aires"
rem Busca una version nueva en GitHub y la instala antes de arrancar.
rem Va en un bloque entre parentesis porque cmd lo lee entero antes de correrlo:
rem asi no importa que la actualizacion cambie este mismo archivo.
if not "%~1"=="ya" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%PROJ%\actualizar.ps1"
  if errorlevel 10 (
    "%~f0" ya
  )
)
rem Para que la extension del navegador pueda abrir el programa
if exist "%PROJ%\scripts\navegador\registrar.bat" call "%PROJ%\scripts\navegador\registrar.bat"
echo.
echo  n8n arrancando. En unos segundos se abre la pagina:
echo    http://localhost:5678/webhook/cv
echo  Editor de n8n: http://localhost:5678
echo  Para apagarlo, cerra esta ventana o apreta Ctrl+C.
echo.
rem Si la abrio la extension, la pagina ya se ve en el panel
if not defined CV_SIN_PAGINA start "" cmd /c "timeout /t 20 >nul & start http://localhost:5678/webhook/cv"
call n8n start
