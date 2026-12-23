@echo off
rem Lo llama el navegador. No tiene que escribir nada en pantalla: la salida es la respuesta para la extension.
if exist "%ProgramFiles%\nodejs\node.exe" (
  "%ProgramFiles%\nodejs\node.exe" "%~dp0abrir_programa.js"
) else (
  node "%~dp0abrir_programa.js"
)
