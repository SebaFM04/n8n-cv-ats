# Actualiza esta instalación con la última versión publicada en GitHub (Releases).
# Lo llama iniciar_n8n.bat antes de arrancar n8n. Códigos de salida: 0 = sin cambios, 10 = se actualizó.
# No toca tu CV (cv_maestro.md), tus salidas ni la API key (vive en n8n, no en esta carpeta).
# Para desactivarlo, creá un archivo vacío llamado no_actualizar.txt en esta carpeta.
param([switch]$Forzar)
$ErrorActionPreference = 'Stop'
$Proj = $PSScriptRoot
$Repo = 'SebaFM04/n8n-cv-ats'   # si usás un fork, poné el tuyo
# Los textos se leen antes de tocar ningún archivo. Si una actualización anterior quedó a medias y no están, sigue igual sin ellos
if (Test-Path "$Proj\scripts\textos.ps1") { . "$Proj\scripts\textos.ps1" } else { function T($clave) { $clave } }

$py = 'python'
if (Test-Path "$Proj\python_path.txt") { $py = (Get-Content "$Proj\python_path.txt" -Raw).Trim().Trim('"') }

# Arma el flow, lo importa en n8n y lo publica (n8n está apagado: este script corre antes de arrancarlo)
function Cargar-Flow {
    & $py "$Proj\fuente_workflow\assemble.py" "$Proj\workflow_cv_ats.json" | Out-Host
    if ($LASTEXITCODE -ne 0) { throw (T 'actualizar.error_armar') }
    $env:NODES_EXCLUDE = '[]'
    $env:N8N_RESTRICT_FILE_ACCESS_TO = $Proj
    $env:N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS = 'false'
    $env:N8N_DIAGNOSTICS_ENABLED = 'false'
    & n8n.cmd import:workflow --input="$Proj\workflow_cv_ats.json" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw (T 'actualizar.error_importar') }
    & n8n.cmd publish:workflow --id=cvAtsWorkflow001 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw (T 'actualizar.error_publicar') }
}

# Cuando no hay nada que actualizar: si la carpeta cambió por otro lado (git pull, un zip descomprimido encima), n8n sigue con el flow
# anterior y la página nueva no anda con él. Acá se vuelve a cargar. Si algo falla, avisa y n8n arranca igual
function Revisar-Flow {
    if (-not (Test-Path "$Proj\scripts\estado_n8n.js") -or -not (Test-Path "$Proj\fuente_workflow\assemble.py")) { return }
    try {
        & $py "$Proj\fuente_workflow\assemble.py" "$Proj\workflow_cv_ats.json" | Out-Null
        if ($LASTEXITCODE -ne 0) { throw (T 'actualizar.error_armar') }
        & node "$Proj\scripts\estado_n8n.js" flow "$Proj\workflow_cv_ats.json" | Out-Null
        if ($LASTEXITCODE -ne 3) { return }   # 0: es el mismo. 1: no se pudo saber
        Write-Host (T 'actualizar.cargando_flow')
        Cargar-Flow
    } catch { Write-Host (T 'actualizar.flow_viejo' @{ motivo = $_.Exception.Message }) -ForegroundColor Yellow }
}

if (Test-Path "$Proj\.git") { Write-Host (T 'actualizar.git'); Revisar-Flow; exit 0 }
if (Test-Path "$Proj\no_actualizar.txt") { Revisar-Flow; exit 0 }

$actual = ''
if (Test-Path "$Proj\VERSION") { $actual = (Get-Content "$Proj\VERSION" -Raw).Trim() }

$zipLocal = $env:CV_ACTUALIZAR_ZIP   # solo para pruebas\probar_actualizador.ps1: usa este zip en vez de GitHub
if ($zipLocal) {
    $nueva = [string]$env:CV_ACTUALIZAR_VERSION
    $huella = [string]$env:CV_ACTUALIZAR_HUELLA
} else {
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $rel = Invoke-RestMethod "https://api.github.com/repos/$Repo/releases/latest" -Headers @{ 'User-Agent' = 'n8n-cv-ats' } -TimeoutSec 15
    } catch {
        Write-Host (T 'actualizar.sin_internet')
        Revisar-Flow
        exit 0
    }
    $nueva = [string]$rel.tag_name
}
if (-not $Forzar -and $nueva -eq $actual) { Write-Host (T 'actualizar.al_dia' @{ version = $actual }); Revisar-Flow; exit 0 }
if (-not $zipLocal) {
    $zip = $rel.assets | Where-Object { $_.name -eq 'n8n-cv-ats.zip' } | Select-Object -First 1
    if (-not $zip) { exit 0 }
    $huella = [string]$zip.digest   # "sha256:...", lo calcula GitHub cuando se publica el archivo
}

# Rutas relativas de todos los archivos de una carpeta, armadas con los nombres. No se cortan a partir de FullName:
# si %TEMP% viene en formato corto (C:\Users\NOMBRE~1), FullName viene en formato largo y el corte cae en cualquier lado.
function Listar-Relativos($carpeta, $prefijo = '') {
    foreach ($x in Get-ChildItem -LiteralPath $carpeta -Force) {
        if ($x.PSIsContainer) { Listar-Relativos (Join-Path $carpeta $x.Name) "$prefijo$($x.Name)\" } else { "$prefijo$($x.Name)" }
    }
}

function Instalar-LibreriasNode {
    Push-Location $Proj
    try { & npm.cmd install --omit=dev --no-audit --no-fund | Out-Null; if ($LASTEXITCODE -ne 0) { throw (T 'actualizar.error_npm') } } finally { Pop-Location }
}

$desde = if ($actual) { $actual } else { (T 'actualizar.sin_numero') }
Write-Host (T 'actualizar.hay_nueva' @{ nueva = $nueva; actual = $desde }) -ForegroundColor Cyan
$tmp = Join-Path $env:TEMP ('cv-ats-' + [Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $tmp | Out-Null
$pisados = @()      # archivos que ya estaban: su copia queda en $tmp\antes
$agregados = @()    # archivos que trajo la versión nueva
$nodeCambio = $false
$tocoFlow = $false
try {
    if ($zipLocal) { Copy-Item $zipLocal "$tmp\paquete.zip" }
    else { Invoke-WebRequest $zip.browser_download_url -OutFile "$tmp\paquete.zip" -UseBasicParsing -TimeoutSec 300 }
    # Cubre una descarga rota o cambiada en el camino. No cubre que alguien publique con la cuenta de GitHub robada
    if (-not $huella) { throw (T 'actualizar.sin_huella') }
    if ("sha256:$((Get-FileHash "$tmp\paquete.zip" -Algorithm SHA256).Hash)" -ne $huella) { throw (T 'actualizar.otra_huella') }
    Expand-Archive "$tmp\paquete.zip" "$tmp\x"
    $src = Join-Path "$tmp\x" 'n8n-cv-ats'
    if (-not (Test-Path "$src\VERSION")) { throw (T 'actualizar.sin_version') }

    $antesPkg = if (Test-Path "$Proj\package.json") { (Get-FileHash "$Proj\package.json").Hash } else { '' }
    # Lo tuyo no se pisa nunca
    $propios = @('cv_maestro.md', 'python_path.txt', 'workflow_cv_ats.json', 'salidas', 'no_actualizar.txt', 'VERSION', 'node_modules', 'historial_cv', 'ats_propios.json', 'importados', 'token_local.txt', 'preferencias.json', 'acceso_n8n.txt')
    foreach ($relativo in Listar-Relativos $src) {
        if ($propios -contains $relativo.Split('\')[0]) { continue }
        if ($relativo -eq 'pruebas\respuesta_claude_local.json') { continue }
        $destino = Join-Path $Proj $relativo
        if (Test-Path $destino) {
            $copia = Join-Path "$tmp\antes" $relativo
            New-Item -ItemType Directory -Force -Path (Split-Path $copia) | Out-Null
            Copy-Item $destino $copia -Force
            $pisados += $relativo
        } else { $agregados += $relativo }
        New-Item -ItemType Directory -Force -Path (Split-Path $destino) | Out-Null
        Copy-Item (Join-Path $src $relativo) $destino -Force
    }

    if ((Get-FileHash "$Proj\package.json").Hash -ne $antesPkg) {
        Write-Host (T 'actualizar.librerias_node')
        $nodeCambio = $true
        Instalar-LibreriasNode
    }

    # Librerías de Python: dependencias.py avisa por stdout. Acá no hay que usar "2>": con ErrorActionPreference = Stop,
    # PowerShell 5.1 convierte cualquier línea de stderr en una excepción (así se cortaba la v1.6.0).
    & $py "$Proj\scripts\dependencias.py" | Out-Host
    if ($LASTEXITCODE -ne 0) {
        Write-Host (T 'actualizar.librerias_python')
        & $py -m pip install --user --quiet -r "$Proj\requirements.txt" | Out-Host
        & $py "$Proj\scripts\dependencias.py" | Out-Host
        if ($LASTEXITCODE -eq 2) { throw (T 'actualizar.sin_reportlab') }
        if ($LASTEXITCODE -ne 0) { Write-Host (T 'instalar.faltan_librerias') -ForegroundColor Yellow }
    }

    $tocoFlow = $true
    Cargar-Flow

    Copy-Item "$src\VERSION" "$Proj\VERSION" -Force
    Write-Host (T 'actualizar.listo' @{ version = $nueva }) -ForegroundColor Green
    exit 10
} catch {
    Write-Host (T 'actualizar.fallo' @{ motivo = $_.Exception.Message }) -ForegroundColor Yellow
    # Vuelve todo a la versión anterior, menos este script y sus textos: si el problema era del actualizador, la próxima vez corre el nuevo
    try {
        $seQuedan = { param($r) $r -eq 'actualizar.ps1' -or $r -eq 'scripts\textos.ps1' -or $r -like 'idiomas\*' }
        foreach ($r in $pisados) { if (-not (& $seQuedan $r)) { Copy-Item (Join-Path "$tmp\antes" $r) (Join-Path $Proj $r) -Force } }
        foreach ($r in $agregados) { if (-not (& $seQuedan $r)) { Remove-Item (Join-Path $Proj $r) -Force -ErrorAction SilentlyContinue } }
        if ($nodeCambio) { Instalar-LibreriasNode }
        if ($tocoFlow) { Cargar-Flow }
        Write-Host (T 'actualizar.quedo' @{ version = $desde })
    } catch {
        Write-Host (T 'actualizar.sin_vuelta' @{ motivo = $_.Exception.Message }) -ForegroundColor Red
        Write-Host (T 'actualizar.a_mano')
    }
    exit 0
} finally {
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
