# Prueba actualizar.ps1 entero, sin internet ni n8n: arma una instalación de mentira en una carpeta temporal,
# le da un zip "nuevo" (CV_ACTUALIZAR_ZIP) y reemplaza n8n, npm y python por simuladores que anotan cómo los llaman.
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File pruebas\probar_actualizador.ps1
$ErrorActionPreference = 'Stop'
$Raiz = Split-Path $PSScriptRoot
$T = Join-Path $env:TEMP ('probar-act-' + [Guid]::NewGuid().ToString())
$script:fallas = 0
$carpetaN8n = $env:N8N_USER_FOLDER
function Ver($nombre, $ok) { if ($ok) { Write-Host "OK    $nombre" } else { Write-Host "FALLA $nombre"; $script:fallas++ } }

$pyReal = 'python'
if (Test-Path "$Raiz\python_path.txt") { $pyReal = (Get-Content "$Raiz\python_path.txt" -Raw).Trim().Trim('"') }
$ascii = New-Object Text.ASCIIEncoding

# Copia lo que usa el actualizador
function Copiar-Proyecto($destino) {
    New-Item -ItemType Directory -Force $destino | Out-Null
    foreach ($d in 'fuente_workflow', 'scripts', 'web', 'idiomas') { Copy-Item "$Raiz\$d" "$destino\$d" -Recurse }
    foreach ($a in 'actualizar.ps1', 'package.json', 'requirements.txt', 'cv_ejemplo.md') { Copy-Item "$Raiz\$a" "$destino\$a" }
}

# Instalación vieja en $T\<caso>\inst y simuladores en $T\<caso>\bin
function Nuevo-Caso($nombre) {
    $c = "$T\$nombre"; $inst = "$c\inst"; $bin = "$c\bin"
    Copiar-Proyecto $inst
    New-Item -ItemType Directory -Force $bin | Out-Null
    'v1.0.0' | Set-Content "$inst\VERSION"
    'mi cv' | Set-Content "$inst\cv_maestro.md"
    '[]' | Set-Content "$inst\ats_propios.json"
    'version vieja' | Set-Content "$inst\web\index.html"
    # Python: dice que falta una librería (también por stderr, como el error real) hasta que se corre pip
    [IO.File]::WriteAllText("$bin\python_falso.cmd", @"
@echo off
echo python %*>>"$c\llamadas.txt"
echo %*| findstr /c:"-m pip" >nul && (echo listo>"$c\pip.txt" & exit /b 0)
echo %*| findstr /c:"dependencias.py" >nul && (if exist "$c\pip.txt" (exit /b 0) else (echo Falta pypdfium2& echo Traceback 1>&2& exit /b 1))
"$pyReal" %*
"@, $ascii)
    [IO.File]::WriteAllText("$inst\python_path.txt", "`"$bin\python_falso.cmd`"", $ascii)
    # n8n: falla una vez si existe falla_<subcomando>.txt
    [IO.File]::WriteAllText("$bin\n8n.cmd", @"
@echo off
echo n8n %1>>"$c\llamadas.txt"
if "%1"=="import:workflow" if exist "$c\falla_import.txt" (del "$c\falla_import.txt" & exit /b 1)
if "%1"=="publish:workflow" if exist "$c\falla_publish.txt" (del "$c\falla_publish.txt" & exit /b 1)
exit /b 0
"@, $ascii)
    [IO.File]::WriteAllText("$bin\npm.cmd", "@echo off`r`necho npm %*>>`"$c\llamadas.txt`"`r`nexit /b 0`r`n", $ascii)
    return $c
}

# $huella: lo que GitHub diría que es el SHA-256 del zip
function Correr($c, $idioma = 'es', $huella = $script:huella) {
    $env:CV_IDIOMA = $idioma
    $antes = $env:PATH; $script:dicho = ''
    $env:PATH = "$c\bin;$antes"; $env:CV_ACTUALIZAR_ZIP = "$T\paquete.zip"; $env:CV_ACTUALIZAR_VERSION = 'v9.9.9'; $env:CV_ACTUALIZAR_HUELLA = $huella; $env:N8N_USER_FOLDER = "$c\datos"
    try { & powershell -NoProfile -ExecutionPolicy Bypass -File "$c\inst\actualizar.ps1" | ForEach-Object { Write-Host "        $_"; $script:dicho += "$_`n" }; return $LASTEXITCODE }
    finally { $env:PATH = $antes; $env:N8N_USER_FOLDER = $carpetaN8n; $env:CV_ACTUALIZAR_ZIP = $null; $env:CV_ACTUALIZAR_VERSION = $null; $env:CV_ACTUALIZAR_HUELLA = $null; $env:CV_IDIOMA = $null }
}
# Base de n8n de mentira con el flow que se indique en meta
function Poner-Base($c, $meta) {
    New-Item -ItemType Directory -Force "$c\datos\.n8n" | Out-Null
    $env:CV_BASE = "$c\datos\.n8n\database.sqlite"; $env:CV_META = $meta
    & node -e 'const {DatabaseSync}=require(`node:sqlite`);const b=new DatabaseSync(process.env.CV_BASE);b.exec(`create table if not exists workflow_entity (id text, active int, meta text); delete from workflow_entity`);b.prepare(`insert into workflow_entity values (?,1,?)`).run(`cvAtsWorkflow001`,process.env.CV_META)' 2>$null
    $env:CV_BASE = $null; $env:CV_META = $null
}
function Leer($a) { if (Test-Path $a) { (Get-Content $a -Raw).Trim() } else { '' } }

try {
    # Paquete "nuevo": cambia la página, trae un archivo más y un CV que NO tiene que pisar al del usuario
    Copiar-Proyecto "$T\paq\n8n-cv-ats"
    $P = "$T\paq\n8n-cv-ats"
    'version nueva' | Set-Content "$P\web\index.html"
    'extra' | Set-Content "$P\scripts\archivo_nuevo.txt"
    'cv ajeno' | Set-Content "$P\cv_maestro.md"
    Add-Content "$P\actualizar.ps1" '# marca de la version nueva'
    'v9.9.9' | Set-Content "$P\VERSION"
    Compress-Archive "$T\paq\n8n-cv-ats" "$T\paquete.zip"
    $script:huella = 'sha256:' + (Get-FileHash "$T\paquete.zip" -Algorithm SHA256).Hash.ToLower()   # así la da GitHub

    $c = Nuevo-Caso 'normal'
    $cod = Correr $c; $ll = Leer "$c\llamadas.txt"
    Ver 'actualiza y avisa con el código 10' ($cod -eq 10)
    Ver 'deja la versión nueva y sus archivos' ((Leer "$c\inst\VERSION") -eq 'v9.9.9' -and (Leer "$c\inst\web\index.html") -eq 'version nueva' -and (Test-Path "$c\inst\scripts\archivo_nuevo.txt"))
    Ver 'instala la librería que falta, aunque Python escriba en stderr' ($ll -match '-m pip install')
    Ver 'importa y publica el flow' ($ll -match 'n8n import:workflow' -and $ll -match 'n8n publish:workflow')
    Ver 'no toca el CV ni la lista de ATS' ((Leer "$c\inst\cv_maestro.md") -eq 'mi cv' -and (Leer "$c\inst\ats_propios.json") -eq '[]')
    Remove-Item "$c\llamadas.txt"
    $cod = Correr $c
    Ver 'si ya está al día no baja ni instala nada' ($cod -eq 0 -and (Leer "$c\llamadas.txt") -notmatch 'n8n |npm |-m pip')

    # Un zip que no es el que se publicó, o que no se puede comprobar, no se abre
    foreach ($caso in @('otra', ('sha256:' + '0' * 64), 'no es el que se public'), @('sin', '', 'no inform')) {
        $c = Nuevo-Caso "huella_$($caso[0])"
        $cod = Correr $c 'es' $caso[1]
        Ver "huella $($caso[0]): no instala nada y sigue con la versión que tenía" ($cod -eq 0 -and (Leer "$c\inst\VERSION") -eq 'v1.0.0' -and (Leer "$c\inst\web\index.html") -eq 'version vieja' -and (Leer "$c\inst\actualizar.ps1") -notmatch 'marca de la version nueva' -and (Leer "$c\llamadas.txt") -notmatch 'n8n |npm |-m pip')
        Ver "huella $($caso[0]): dice por qué" ($script:dicho -match $caso[2] -and $script:dicho -match 'Segu.{1,3}s con v1\.0\.0')
    }

    # La carpeta cambió sin pasar por el actualizador (git pull, un zip encima): hay que volver a cargar el flow
    foreach ($caso in 'git', 'no_actualizar', 'al_dia') {
        $c = Nuevo-Caso "flow_$caso"; $inst = "$c\inst"
        if ($caso -eq 'git') { New-Item -ItemType Directory "$inst\.git" | Out-Null }
        if ($caso -eq 'no_actualizar') { 'x' | Set-Content "$inst\no_actualizar.txt" }
        if ($caso -eq 'al_dia') { 'v9.9.9' | Set-Content "$inst\VERSION" }
        Poner-Base $c '{"huella":"vieja"}'
        $cod = Correr $c; $ll = Leer "$c\llamadas.txt"
        Ver "${caso}: si el flow cambió, lo carga y lo publica" ($cod -eq 0 -and $ll -match 'n8n import:workflow' -and $ll -match 'n8n publish:workflow' -and $script:dicho -match 'Cargando en n8n')
        Poner-Base $c (ConvertTo-Json -Compress (Get-Content "$inst\workflow_cv_ats.json" -Raw -Encoding UTF8 | ConvertFrom-Json).meta)
        Remove-Item "$c\llamadas.txt"
        $cod = Correr $c; $ll = Leer "$c\llamadas.txt"
        Ver "${caso}: si es el mismo, no lo toca" ($cod -eq 0 -and $ll -notmatch 'n8n ')
    }
    'x' | Set-Content "$c\falla_import.txt"
    Poner-Base $c '{"huella":"vieja"}'
    $cod = Correr $c
    Ver 'si no lo puede cargar, avisa y n8n arranca igual' ($cod -eq 0 -and $script:dicho -match 'No pude cargar los cambios en n8n')

    # En inglés, y con un idioma a medio traducir: lo que falta sale en inglés
    $c = Nuevo-Caso 'ingles'
    $cod = Correr $c 'en'
    Ver 'en inglés: actualiza y avisa en inglés' ($cod -eq 10 -and $script:dicho -match 'There is a new version: v9\.9\.9 \(you have v1\.0\.0\)' -and $script:dicho -match 'Done: you now have version v9\.9\.9' -and $script:dicho -notmatch '[áéíóúñ¿]|actualizar\.')
    '{ "_idioma": "x", "actualizar.al_dia": "Em dia: {version}" }' | Set-Content "$c\inst\idiomas\pt.json"
    '{ "idioma": "pt" }' | Set-Content "$c\inst\preferencias.json"
    $cod = Correr $c ''
    Ver 'usa el idioma elegido en la página' ($cod -eq 0 -and $script:dicho -match 'Em dia: v9\.9\.9')
    # Quedó a medias una actualización y faltan los textos: el actualizador anda igual
    $c = Nuevo-Caso 'sin_textos'
    Remove-Item "$c\inst\idiomas", "$c\inst\scripts\textos.ps1" -Recurse
    Ver 'sin los textos también actualiza' ((Correr $c) -eq 10)

    foreach ($paso in 'import', 'publish') {
        $c = Nuevo-Caso "falla_$paso"
        'x' | Set-Content "$c\falla_$paso.txt"
        $cod = Correr $c; $ll = Leer "$c\llamadas.txt"
        Ver "si falla $paso, vuelve a la versión anterior" ($cod -eq 0 -and (Leer "$c\inst\VERSION") -eq 'v1.0.0' -and (Leer "$c\inst\web\index.html") -eq 'version vieja' -and -not (Test-Path "$c\inst\scripts\archivo_nuevo.txt"))
        Ver "si falla $paso, vuelve a cargar el flow anterior" (([regex]::Matches($ll, 'n8n import:workflow')).Count -eq 2 -and $ll.EndsWith('n8n publish:workflow'))
        Ver "si falla $paso, conserva el actualizador nuevo y el CV" ((Leer "$c\inst\actualizar.ps1") -match 'marca de la version nueva' -and (Leer "$c\inst\cv_maestro.md") -eq 'mi cv')
        $cod = Correr $c
        Ver "después de fallar $paso, el arranque siguiente actualiza" ($cod -eq 10 -and (Leer "$c\inst\VERSION") -eq 'v9.9.9')
    }
} finally {
    Remove-Item $T -Recurse -Force -ErrorAction SilentlyContinue
}
if ($script:fallas) { Write-Host "$($script:fallas) falla(s)"; exit 1 }
Write-Host 'Todo OK'
