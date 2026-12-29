# Instalador del flow "CV adaptado a ATS" para n8n (Windows)
# Se puede correr varias veces: lo que ya esta instalado se saltea.
$ErrorActionPreference = 'Stop'
$Proj = $PSScriptRoot
. "$Proj\scripts\textos.ps1"   # T 'clave': los textos, en el idioma de Windows o el elegido en la página
$env:PYTHONIOENCODING = 'utf-8'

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
        Write-Host (T 'instalar.preparando' @{ modulo = $m })
        Push-Location $d
        & cmd.exe /d /s /c $cmd
        $res = $LASTEXITCODE
        Pop-Location
        if ($res -ne 0 -and ($m -eq 'sqlite3' -or $m -eq 'isolated-vm')) {
            $env:Path = $pathAnterior
            throw (T 'instalar.error_preparar' @{ modulo = $m })
        }
    }
    $env:Path = $pathAnterior
}

Write-Host (T 'instalar.carpeta' @{ carpeta = $Proj }) -ForegroundColor Green

# 1) Node.js 24 o mas nuevo (lo pide n8n)
Paso "Node.js"
$instalarNode = $true
if (Tiene node) {
    $mayor = [int]((node -v).TrimStart('v').Split('.')[0])
    if ($mayor -ge 24) { $instalarNode = $false; Write-Host "OK: Node $(node -v)" }
    else { Write-Host (T 'instalar.node_viejo' @{ version = (node -v) }) }
}
if ($instalarNode) {
    winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
    RecargarPath
    if (-not (Tiene node)) { throw (T 'instalar.node_no_ve') }
}

# 2) Python 3 (para generar el PDF)
Paso "Python"
$py = $null
if (Tiene py) { try { $py = (& py -3 -c "import sys; print(sys.executable)").Trim() } catch { $py = $null } }
if (-not $py) {
    winget install -e --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements
    RecargarPath
    if (-not (Tiene py)) { throw (T 'instalar.python_no_ve') }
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
if ($LASTEXITCODE -eq 2) { throw (T 'instalar.sin_reportlab') }
if ($LASTEXITCODE -ne 0) { Write-Host (T 'instalar.faltan_librerias') -ForegroundColor Yellow }
else { Write-Host "OK: $(T 'instalar.librerias')" }

# 3) Libreria docx (para generar el DOCX)
Paso (T 'instalar.docx')
Push-Location $Proj
& npm.cmd install --omit=dev --no-audit --no-fund --loglevel=error
$res = $LASTEXITCODE
Pop-Location
if ($res -ne 0) { throw (T 'instalar.fallo_npm') }
Write-Host "OK: docx"

# 4) n8n
Paso (T 'instalar.n8n')
$paquete = 'n8n@2.50.12'   # Version fija: es la que se probo con este flow
$n8nOk = $false
if (Tiene n8n) { try { $v = & n8n.cmd --version; $n8nOk = ($LASTEXITCODE -eq 0 -and $v) } catch { $n8nOk = $false } }
if (-not $n8nOk) {
    # Se instala con --ignore-scripts: @confluentinc/kafka-javascript (nodo Kafka, que el flow no usa)
    # no trae binario para Node 26 y, sin Visual Studio, hace fallar toda la instalacion.
    # Despues se corren solo los scripts de los modulos nativos que hacen falta.
    & npm.cmd install -g $paquete --ignore-scripts --no-audit --no-fund --loglevel=error
    if ($LASTEXITCODE -ne 0) { throw (T 'instalar.fallo_n8n') }
    $n8nDir = Join-Path (& npm.cmd root -g).Trim() 'n8n'
    Instalar-Nativos $n8nDir
    RecargarPath
}
$v = "$(& n8n.cmd --version)".Trim()
Write-Host "OK: n8n $v"
# Un n8n que ya estaba no se cambia: puede tener otros flows
$probada = $paquete.Split('@')[1]
if ($v -ne $probada) { Write-Host (T 'instalar.n8n_otra' @{ version = $v; probada = $probada }) -ForegroundColor Yellow }

# Misma configuracion que iniciar_n8n.bat
$env:NODES_EXCLUDE = '[]'
$env:N8N_RESTRICT_FILE_ACCESS_TO = $Proj
$env:N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS = 'false'
$env:N8N_DIAGNOSTICS_ENABLED = 'false'

# 5) Credencial de Anthropic
Paso (T 'instalar.key')
Write-Host (T 'instalar.key_cifrada')
# Si la credencial ya esta en n8n, Enter la deja como esta (solo se mira si existe: no se descifra ni se muestra)
& n8n.cmd export:credentials --id=anthropicHeaderAuth | Out-Null
$yaEsta = ($LASTEXITCODE -eq 0)
$pregunta = if ($yaEsta) { (T 'instalar.key_ya') } else { (T 'instalar.key_pega') }
$sec = Read-Host $pregunta -AsSecureString
$key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
if (-not $key -and $yaEsta) {
    Write-Host (T 'instalar.key_queda')
} else {
    if (-not $key) { $key = 'PEGAR_TU_API_KEY_ACA'; Write-Host (T 'instalar.key_despues') -ForegroundColor Yellow }
    $cred = @(@{ id = 'anthropicHeaderAuth'; name = 'Anthropic API'; type = 'httpHeaderAuth'; data = @{ name = 'x-api-key'; value = $key } })
    $tmp = Join-Path $env:TEMP ("cred_" + [Guid]::NewGuid().ToString() + ".json")
    try {
        [IO.File]::WriteAllText($tmp, (ConvertTo-Json -InputObject $cred -Depth 5))
        & n8n.cmd import:credentials --input="$tmp"
        if ($LASTEXITCODE -ne 0) { throw (T 'instalar.fallo_key') }
    } finally {
        Remove-Item $tmp -Force -ErrorAction SilentlyContinue
        $key = $null
    }
}

# 6) Workflow
Paso (T 'instalar.flujo')
New-Item -ItemType Directory -Force -Path "$Proj\salidas" | Out-Null
if (-not (Test-Path "$Proj\cv_maestro.md")) {
    Copy-Item "$Proj\cv_ejemplo.md" "$Proj\cv_maestro.md"
    Write-Host (T 'instalar.sin_cv') -ForegroundColor Yellow
}
# Arma el workflow con la ruta de esta carpeta
& $py "$Proj\fuente_workflow\assemble.py" "$Proj\workflow_cv_ats.json"
if ($LASTEXITCODE -ne 0) { throw (T 'instalar.error_flujo') }
& n8n.cmd import:workflow --input="$Proj\workflow_cv_ats.json"
if ($LASTEXITCODE -ne 0) { throw (T 'actualizar.error_importar') }
& n8n.cmd publish:workflow --id=cvAtsWorkflow001
if ($LASTEXITCODE -ne 0) { throw (T 'actualizar.error_publicar') }

# Para que la extension del navegador pueda abrir el programa
& cmd.exe /c "`"$Proj\scripts\navegador\registrar.bat`""

Paso (T 'instalar.claude')
if (Tiene "claude") {
    Write-Host (T 'instalar.claude_ok')
} else {
    Write-Host (T 'instalar.claude_falta') -ForegroundColor Yellow
}

Write-Host ""
Write-Host (T 'instalar.listo') -ForegroundColor Green
Write-Host "  http://localhost:5678/webhook/cv" -ForegroundColor Green
