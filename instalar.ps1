# Instalador del flow "CV adaptado a ATS" para n8n (Windows)
# Se puede correr varias veces: lo que ya esta instalado se saltea.
$ErrorActionPreference = 'Stop'
$Proj = $PSScriptRoot

function Paso($t) { Write-Host ""; Write-Host "==> $t" -ForegroundColor Cyan }
function Tiene($c) { [bool](Get-Command $c -ErrorAction SilentlyContinue) }
function RecargarPath {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

function Instalar-Nativos($n8nDir) {
    $pathAnterior = $env:Path
    $env:Path = "$n8nDir\node_modules\.bin;" + $env:Path
    $nativos = 'sqlite3', 'isolated-vm', '@parcel/watcher', '@sentry/node-cpu-profiler',
               '@sentry/node-native-stacktrace', 'msgpackr-extract', 'protobufjs'
    foreach ($m in $nativos) {
        $d = Join-Path $n8nDir "node_modules\$m"
        if (-not (Test-Path "$d\package.json")) { continue }
        $s = (Get-Content "$d\package.json" -Raw | ConvertFrom-Json).scripts
        $cmd = $s.install
        if (-not $cmd) { $cmd = $s.postinstall }
        if (-not $cmd) { continue }
        Write-Host "  preparando $m"
        Push-Location $d
        & cmd.exe /d /s /c $cmd
        $res = $LASTEXITCODE
        Pop-Location
        if ($res -ne 0 -and ($m -eq 'sqlite3' -or $m -eq 'isolated-vm')) {
            $env:Path = $pathAnterior
            throw "No se pudo preparar $m para n8n."
        }
    }
    $env:Path = $pathAnterior
}

Write-Host "Instalando en: $Proj" -ForegroundColor Green

# 1) Node.js 24 o mas nuevo (lo pide n8n)
Paso "Node.js"
$instalarNode = $true
if (Tiene node) {
    $mayor = [int]((node -v).TrimStart('v').Split('.')[0])
    if ($mayor -ge 24) { $instalarNode = $false; Write-Host "OK: Node $(node -v)" }
    else { Write-Host "Tenes Node $(node -v) y n8n necesita 24 o mas. Actualizando..." }
}
if ($instalarNode) {
    winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
    RecargarPath
    if (-not (Tiene node)) { throw "Node se instalo pero esta ventana no lo ve. Cerrala y corre instalar.bat de nuevo." }
}

# 2) Python 3 (para generar el PDF)
Paso "Python"
$py = $null
if (Tiene py) { try { $py = (& py -3 -c "import sys; print(sys.executable)").Trim() } catch { $py = $null } }
if (-not $py) {
    winget install -e --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements
    RecargarPath
    if (-not (Tiene py)) { throw "Python se instalo pero esta ventana no lo ve. Cerrala y corre instalar.bat de nuevo." }
    $py = (& py -3 -c "import sys; print(sys.executable)").Trim()
}
Write-Host "OK: $py"
# Ruta absoluta para evitar el alias de Python de Microsoft Store
[IO.File]::WriteAllText("$Proj\python_path.txt", "`"$py`"")
# reportlab genera el PDF; pypdfium2 hace la vista previa e importa el CV desde un PDF
& $py "$Proj\scripts\dependencias.py"
if ($LASTEXITCODE -ne 0) {
    & $py -m pip install --user --quiet -r "$Proj\requirements.txt"
    & $py "$Proj\scripts\dependencias.py"
}
if ($LASTEXITCODE -eq 2) { throw "No se pudo instalar reportlab." }
if ($LASTEXITCODE -ne 0) { Write-Host "AVISO: faltan librerias de Python. Puede que no tengas vista previa ni importacion desde PDF." -ForegroundColor Yellow }
else { Write-Host "OK: librerias de Python" }

# 3) Libreria docx (para generar el DOCX)
Paso "Libreria docx"
Push-Location $Proj
& npm.cmd install --no-audit --no-fund --loglevel=error
$res = $LASTEXITCODE
Pop-Location
if ($res -ne 0) { throw "Fallo npm install en la carpeta del proyecto." }
Write-Host "OK: docx"

# 4) n8n
Paso "n8n (puede tardar varios minutos la primera vez)"
$n8nOk = $false
if (Tiene n8n) { try { $v = & n8n.cmd --version; $n8nOk = ($LASTEXITCODE -eq 0 -and $v) } catch { $n8nOk = $false } }
if (-not $n8nOk) {
    # Se instala con --ignore-scripts: @confluentinc/kafka-javascript (nodo Kafka, que el flow no usa)
    # no trae binario para Node 26 y, sin Visual Studio, hace fallar toda la instalacion.
    # Despues se corren solo los scripts de los modulos nativos que hacen falta.
    # Version fija: es la que se probo con este flow.
    & npm.cmd install -g n8n@2.50.12 --ignore-scripts --no-audit --no-fund --loglevel=error
    if ($LASTEXITCODE -ne 0) { throw "Fallo la instalacion de n8n." }
    $n8nDir = Join-Path (& npm.cmd root -g).Trim() 'n8n'
    Instalar-Nativos $n8nDir
    RecargarPath
}
Write-Host "OK: n8n $(& n8n.cmd --version)"

# Misma configuracion que iniciar_n8n.bat
$env:NODES_EXCLUDE = '[]'
$env:N8N_RESTRICT_FILE_ACCESS_TO = $Proj
$env:N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS = 'false'
$env:N8N_DIAGNOSTICS_ENABLED = 'false'

# 5) Credencial de Anthropic
Paso "API key de Anthropic"
Write-Host "La key se guarda cifrada dentro de n8n, no en esta carpeta."
# Si la credencial ya esta en n8n, Enter la deja como esta (solo se mira si existe: no se descifra ni se muestra)
& n8n.cmd export:credentials --id=anthropicHeaderAuth | Out-Null
$yaEsta = ($LASTEXITCODE -eq 0)
$pregunta = if ($yaEsta) { "Ya hay una key cargada. Enter para dejarla como esta, o pega otra" } else { "Pega tu API key (o Enter para cargarla despues desde n8n)" }
$sec = Read-Host $pregunta -AsSecureString
$key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
if (-not $key -and $yaEsta) {
    Write-Host "OK: queda la que ya tenias."
} else {
    if (-not $key) { $key = 'PEGAR_TU_API_KEY_ACA'; Write-Host "Sin key por ahora. Despues la cargas en n8n (ver README.md)." -ForegroundColor Yellow }
    $cred = @(@{ id = 'anthropicHeaderAuth'; name = 'Anthropic API'; type = 'httpHeaderAuth'; data = @{ name = 'x-api-key'; value = $key } })
    $tmp = Join-Path $env:TEMP ("cred_" + [Guid]::NewGuid().ToString() + ".json")
    try {
        [IO.File]::WriteAllText($tmp, (ConvertTo-Json -InputObject $cred -Depth 5))
        & n8n.cmd import:credentials --input="$tmp"
    } finally {
        Remove-Item $tmp -Force -ErrorAction SilentlyContinue
        $key = $null
    }
}

# 6) Workflow
Paso "Importando y publicando el workflow"
New-Item -ItemType Directory -Force -Path "$Proj\salidas" | Out-Null
if (-not (Test-Path "$Proj\cv_maestro.md")) {
    Copy-Item "$Proj\cv_ejemplo.md" "$Proj\cv_maestro.md"
    Write-Host "No habia cv_maestro.md: copie cv_ejemplo.md. Reemplazalo por tu CV." -ForegroundColor Yellow
}
# Arma el workflow con la ruta de esta carpeta
& $py "$Proj\fuente_workflow\assemble.py" "$Proj\workflow_cv_ats.json"
if ($LASTEXITCODE -ne 0) { throw "No se pudo armar el workflow." }
& n8n.cmd import:workflow --input="$Proj\workflow_cv_ats.json"
& n8n.cmd publish:workflow --id=cvAtsWorkflow001

# Para que la extension del navegador pueda abrir el programa
& cmd.exe /c "`"$Proj\scripts\navegador\registrar.bat`""

Paso "Claude Code (para adaptar el CV con tu suscripcion)"
if (Tiene "claude") {
    Write-Host "Claude Code esta instalado. Si todavia no iniciaste sesion, corre: claude auth login"
} else {
    Write-Host "No encontre Claude Code. Si queres adaptar el CV con tu suscripcion de Claude (Pro o Max)," -ForegroundColor Yellow
    Write-Host "instalalo desde https://code.claude.com y despues corre: claude auth login" -ForegroundColor Yellow
    Write-Host "Si vas a usar la API key, no hace falta."
}

Write-Host ""
Write-Host "Listo. Ahora abri iniciar_n8n.bat y usa la pagina:" -ForegroundColor Green
Write-Host "  http://localhost:5678/webhook/cv" -ForegroundColor Green
