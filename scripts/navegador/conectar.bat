@echo off
chcp 65001 >nul
title CV para postulaciones
rem Se descarga desde el panel de la extension, que no puede ver tus carpetas ni abrir programas por su cuenta.
rem Pregunta donde esta el programa, lo registra para que la extension lo pueda abrir y lo abre. No baja ni borra nada.
rem Tambien sirve arrastrarle encima la carpeta del programa.
setlocal
set "CARPETA=%~1"
if defined CARPETA goto revisar

echo.
echo  Buscando el programa en Documentos, Descargas y Escritorio...
rem La ventana de Windows para elegir. Si lo encuentra solo, ya aparece elegido y alcanza con aceptar
rem Documentos, Descargas y Escritorio pueden estar en OneDrive o en otro disco: se miran las dos ubicaciones
set "BUSCAR=$w = New-Object -ComObject Shell.Application;"
set "BUSCAR=%BUSCAR% $l = @('Personal', 'Downloads', 'Desktop' | ForEach-Object { $w.Namespace('shell:' + $_).Self.Path });"
set "BUSCAR=%BUSCAR% $l += 'Documents', 'Downloads', 'Desktop' | ForEach-Object { $env:USERPROFILE + '\' + $_ };"
set "BUSCAR=%BUSCAR% $l = @($l | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique);"
set "BUSCAR=%BUSCAR% $e = Get-ChildItem -LiteralPath $l -Filter iniciar_n8n.bat -Recurse -Depth 3 -File -ErrorAction SilentlyContinue;"
set "BUSCAR=%BUSCAR% $e = $e | Sort-Object { Test-Path -LiteralPath ($_.DirectoryName + '\workflow_cv_ats.json') }, LastWriteTime -Descending | Select-Object -First 1;"
set "ELEGIR=Add-Type -AssemblyName System.Windows.Forms; $d = New-Object Windows.Forms.OpenFileDialog;"
set "ELEGIR=%ELEGIR% $d.Title = 'Entrá a la carpeta del programa y elegí iniciar_n8n.bat'; $d.Filter = 'El programa|iniciar_n8n.bat';"
set "ELEGIR=%ELEGIR% $d.InitialDirectory = $l[0]; if ($e) { $d.InitialDirectory = $e.DirectoryName; $d.FileName = $e.Name };"
set "ELEGIR=%ELEGIR% $f = New-Object Windows.Forms.Form -Property @{ TopMost = $true }; if ($d.ShowDialog($f) -eq 'OK') { Split-Path -LiteralPath $d.FileName }"
for /f "usebackq delims=" %%C in (`powershell -NoProfile -Command "%BUSCAR% %ELEGIR%"`) do set "CARPETA=%%C"
if not defined CARPETA (
  echo.
  echo  No elegiste ninguna carpeta. Si todavía no tenés el programa, descargalo de:
  echo    https://github.com/SebaFM04/n8n-cv-ats/releases/latest
  goto fin
)

:revisar
if not exist "%CARPETA%\iniciar_n8n.bat" (
  echo.
  echo  En esa carpeta no está el programa: falta iniciar_n8n.bat.
  goto fin
)
if not exist "%CARPETA%\workflow_cv_ats.json" (
  echo.
  echo  El programa está descargado, pero falta instalarlo.
  echo  Abrí instalar.bat en esta carpeta y, cuando termine, volvé al panel:
  echo    "%CARPETA%"
  goto fin
)
rem Una version anterior a la 1.12 no trae estos archivos: al abrirla se actualiza y se registra sola
if not exist "%CARPETA%\scripts\navegador\abrir_programa.js" (
  start "CV para postulaciones" /min "%CARPETA%\iniciar_n8n.bat"
  exit /b 0
)
call "%CARPETA%\scripts\navegador\registrar.bat"
set "NODO=node"
if exist "%ProgramFiles%\nodejs\node.exe" set "NODO=%ProgramFiles%\nodejs\node.exe"
rem El mismo camino que usa el boton del panel: si ya esta abierto, no abre otro
"%NODO%" "%CARPETA%\scripts\navegador\abrir_programa.js" abrir
if errorlevel 1 (
  echo.
  echo  No pude abrir el programa. Abrí iniciar_n8n.bat en esta carpeta:
  echo    "%CARPETA%"
  goto fin
)
echo.
echo  Listo. Volvé al panel de la extensión: se conecta solo. Puede tardar un minuto.
timeout /t 6 >nul 2>nul
exit /b 0

:fin
echo.
pause
exit /b 1
