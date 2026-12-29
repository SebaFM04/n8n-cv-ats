# Prueba instalar.ps1 sin instalar nada: lo corre en una copia temporal, con programas falsos que anotan cómo los llaman.
# N8N_USER_FOLDER apunta a la carpeta temporal y registrar.bat es de mentira: no toca el n8n, la key ni el registro de esta PC.
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File pruebas\probar_instalador.ps1
$ErrorActionPreference = 'Stop'
$Raiz = Split-Path $PSScriptRoot
$T = Join-Path $env:TEMP ('probar-inst-' + [Guid]::NewGuid().ToString())
$script:fallas = 0
function Ver($nombre, $ok) { if ($ok) { Write-Host "OK    $nombre" } else { Write-Host "FALLA $nombre"; $script:fallas++ } }
function Leer($a) { if (Test-Path $a) { (Get-Content $a -Raw).Trim() } else { '' } }

$pyReal = 'python'
if (Test-Path "$Raiz\python_path.txt") { $pyReal = (Get-Content "$Raiz\python_path.txt" -Raw).Trim().Trim('"') }
$ascii = New-Object Text.ASCIIEncoding
$probada = [regex]::Match((Get-Content "$Raiz\instalar.ps1" -Raw), 'n8n@([0-9.]+)').Groups[1].Value

# $falla: subcomando de n8n que sale mal. $conKey: n8n ya tiene la credencial. $key: lo que se escribe cuando la pide
function Correr($nombre, $version = $probada, $falla = 'ninguno', $conKey = $false, $key = '') {
    $c = "$T\$nombre"; $inst = "$c\inst"; $bin = "$c\bin"
    New-Item -ItemType Directory -Force $inst, $bin, "$c\tmp" | Out-Null
    foreach ($d in 'fuente_workflow', 'scripts', 'web', 'idiomas') { Copy-Item "$Raiz\$d" "$inst\$d" -Recurse }
    foreach ($a in 'instalar.ps1', 'package.json', 'requirements.txt', 'cv_ejemplo.md') { Copy-Item "$Raiz\$a" "$inst\$a" }
    [IO.File]::WriteAllText("$inst\scripts\navegador\registrar.bat", "@exit /b 0`r`n", $ascii)
    # "py -3 -c ..." contesta dónde está Python
    [IO.File]::WriteAllText("$bin\py.cmd", "@echo $bin\python_falso.cmd`r`n", $ascii)
    [IO.File]::WriteAllText("$bin\python_falso.cmd", @"
@echo off
echo %*| findstr /c:"dependencias.py" >nul && exit /b 0
"$pyReal" %*
"@, $ascii)
    foreach ($p in 'npm', 'winget', 'claude') { [IO.File]::WriteAllText("$bin\$p.cmd", "@echo $p %*>>`"$c\llamadas.txt`"`r`n@exit /b 0`r`n", $ascii) }
    $exporta = if ($conKey) { 0 } else { 1 }
    [IO.File]::WriteAllText("$bin\n8n.cmd", @"
@echo off
if "%1"=="--version" (echo $version& exit /b 0)
echo n8n %1>>"$c\llamadas.txt"
if "%1"=="$falla" exit /b 1
if "%1"=="export:credentials" exit /b $exporta
exit /b 0
"@, $ascii)

    $antes = @{}
    $nuevas = @{ PATH = "$bin;$env:PATH"; N8N_USER_FOLDER = "$c\datos"; TEMP = "$c\tmp"; TMP = "$c\tmp"; CV_IDIOMA = 'es'; CV_KEY_PRUEBA = $key }
    foreach ($k in $nuevas.Keys) { $antes[$k] = [Environment]::GetEnvironmentVariable($k); [Environment]::SetEnvironmentVariable($k, $nuevas[$k]) }
    # Read-Host lee del teclado: se reemplaza por una función que contesta lo que dice la prueba
    $orden = "function Read-Host { if (`$env:CV_KEY_PRUEBA) { ConvertTo-SecureString `$env:CV_KEY_PRUEBA -AsPlainText -Force } else { New-Object Security.SecureString } }; & '$inst\instalar.ps1'; exit 0"
    $ErrorActionPreference = 'Continue'   # el instalador que corta escribe en stderr, y eso acá no es un error
    try { $dicho = & powershell -NoProfile -ExecutionPolicy Bypass -Command $orden 2>&1 | ForEach-Object { "$_" }; $cod = $LASTEXITCODE }
    finally { foreach ($k in $antes.Keys) { [Environment]::SetEnvironmentVariable($k, $antes[$k]) } }
    return @{ codigo = $cod; dicho = ($dicho -join "`n"); llamadas = (Leer "$c\llamadas.txt"); sobras = @(Get-ChildItem "$c\tmp" -Filter 'cred_*').Count }
}

try {
    $r = Correr 'normal' -key 'clave-de-mentira'
    Ver 'instala, carga la key y el flow, y termina con "Listo"' ($r.codigo -eq 0 -and $r.dicho -match 'Listo\. Ahora' -and $r.llamadas -match 'n8n import:credentials' -and $r.llamadas -match 'n8n publish:workflow')
    Ver 'con la versión probada de n8n no avisa nada ni lo reinstala' ($r.dicho -notmatch 'programa se prob' -and $r.llamadas -notmatch 'npm install -g')
    if ($r.codigo -ne 0) { Write-Host $r.dicho }

    $r = Correr 'falla_key' -falla 'import:credentials' -key 'clave-de-mentira'
    Ver 'si n8n no guarda la key, corta y lo dice' ($r.codigo -ne 0 -and $r.dicho -match 'no pudo guardar la API key' -and $r.dicho -notmatch 'Listo\. Ahora' -and $r.llamadas -notmatch 'import:workflow')
    Ver 'y no deja la key en un archivo temporal' ($r.sobras -eq 0)

    $r = Correr 'con_key' -conKey $true
    Ver 'con una key ya cargada, Enter la deja como está' ($r.codigo -eq 0 -and $r.llamadas -notmatch 'import:credentials' -and $r.dicho -match 'Listo\. Ahora')

    $r = Correr 'otro_n8n' -version '1.99.0'
    Ver 'con otra versión de n8n avisa cuál se probó, no la cambia y sigue' ($r.codigo -eq 0 -and $r.dicho -match "1\.99\.0 y el programa se prob\S+ con la $([regex]::Escape($probada))" -and $r.llamadas -notmatch 'npm install -g' -and $r.dicho -match 'Listo\. Ahora')
} finally {
    Remove-Item $T -Recurse -Force -ErrorAction SilentlyContinue
}
if ($script:fallas) { Write-Host "$($script:fallas) falla(s)"; exit 1 }
Write-Host 'Todo OK'
