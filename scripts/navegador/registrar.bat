@echo off
rem Le avisa a los navegadores, solo para este usuario de Windows, donde esta el programa: asi la extension puede abrirlo.
rem Lo llaman instalar.ps1 e iniciar_n8n.bat. Se repite en cada inicio por si moviste la carpeta.
setlocal
set "REG=%SystemRoot%\System32\reg.exe"
set "NOMBRE=NativeMessagingHosts\com.cv_postulaciones.programa"
rem Opera usa el registro de Chrome
"%REG%" add "HKCU\Software\Google\Chrome\%NOMBRE%" /ve /t REG_SZ /d "%~dp0chromium.json" /f >nul 2>nul
"%REG%" add "HKCU\Software\Mozilla\%NOMBRE%" /ve /t REG_SZ /d "%~dp0firefox.json" /f >nul 2>nul
for %%C in ("Microsoft\Edge" "BraveSoftware\Brave-Browser" "Chromium") do (
  "%REG%" query "HKCU\Software\%%~C" >nul 2>nul && "%REG%" add "HKCU\Software\%%~C\%NOMBRE%" /ve /t REG_SZ /d "%~dp0chromium.json" /f >nul 2>nul
)
exit /b 0
