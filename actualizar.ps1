# Actualiza esta instalación con la última versión publicada en GitHub (Releases).
# Lo llama iniciar_n8n.bat antes de arrancar n8n. Códigos de salida: 0 = sin cambios, 10 = se actualizó.
# No toca tu CV (cv_maestro.md), tus salidas ni la API key (vive en n8n, no en esta carpeta).
# Para desactivarlo, creá un archivo vacío llamado no_actualizar.txt en esta carpeta.
param([switch]$Forzar)
$ErrorActionPreference = 'Stop'
$Proj = $PSScriptRoot
$Repo = 'SebaFM04/n8n-cv-ats'   # si usás un fork, poné el tuyo

if (Test-Path "$Proj\.git") { Write-Host 'Copia de desarrollo (git): no se actualiza sola, usá git pull.'; exit 0 }
if (Test-Path "$Proj\no_actualizar.txt") { exit 0 }

$actual = ''
if (Test-Path "$Proj\VERSION") { $actual = (Get-Content "$Proj\VERSION" -Raw).Trim() }

try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $rel = Invoke-RestMethod "https://api.github.com/repos/$Repo/releases/latest" -Headers @{ 'User-Agent' = 'n8n-cv-ats' } -TimeoutSec 15
} catch {
    Write-Host 'No pude buscar actualizaciones (¿sin internet?). Sigo con la versión que tenés.'
    exit 0
}
$nueva = [string]$rel.tag_name
if (-not $Forzar -and $nueva -eq $actual) { Write-Host "Versión al día ($actual)."; exit 0 }
$zip = $rel.assets | Where-Object { $_.name -eq 'n8n-cv-ats.zip' } | Select-Object -First 1
if (-not $zip) { exit 0 }

$desde = if ($actual) { $actual } else { 'una versión sin número' }
Write-Host "Hay una versión nueva: $nueva (tenés $desde). Actualizando..." -ForegroundColor Cyan
$tmp = Join-Path $env:TEMP ('cv-ats-' + [Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
    Invoke-WebRequest $zip.browser_download_url -OutFile "$tmp\paquete.zip" -UseBasicParsing -TimeoutSec 300
    Expand-Archive "$tmp\paquete.zip" "$tmp\x"
    $src = Join-Path "$tmp\x" 'n8n-cv-ats'
    if (-not (Test-Path "$src\VERSION")) { throw 'el paquete descargado no tiene el archivo VERSION' }

    $antesPkg = if (Test-Path "$Proj\package.json") { (Get-FileHash "$Proj\package.json").Hash } else { '' }
    # Lo tuyo no se pisa nunca
    $propios = @('cv_maestro.md', 'python_path.txt', 'workflow_cv_ats.json', 'salidas', 'no_actualizar.txt', 'VERSION', 'node_modules', 'historial_cv', 'ats_propios.json', 'importados')
    Get-ChildItem $src -Recurse -File | ForEach-Object {
        $relativo = $_.FullName.Substring($src.Length + 1)
        if ($propios -contains $relativo.Split('\')[0]) { return }
        if ($relativo -eq 'pruebas\respuesta_claude_local.json') { return }
        $destino = Join-Path $Proj $relativo
        New-Item -ItemType Directory -Force -Path (Split-Path $destino) | Out-Null
        Copy-Item $_.FullName $destino -Force
    }

    if ((Get-FileHash "$Proj\package.json").Hash -ne $antesPkg) {
        Write-Host 'Actualizando librerías de Node...'
        Push-Location $Proj; try { & npm.cmd install --omit=dev --no-audit --no-fund | Out-Null } finally { Pop-Location }
    }

    # Rearmar y reimportar el flow (n8n está apagado: este script corre antes de arrancarlo)
    $py = 'python'
    if (Test-Path "$Proj\python_path.txt") { $py = (Get-Content "$Proj\python_path.txt" -Raw).Trim().Trim('"') }
    & $py "$Proj\fuente_workflow\assemble.py" "$Proj\workflow_cv_ats.json"
    if ($LASTEXITCODE -ne 0) { throw 'no pude armar el workflow' }
    # Desde la v1.6.0: pypdfium2 para la vista previa del PDF e importar el CV desde un PDF
    & $py -c "import pypdfium2" 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Host 'Instalando pypdfium2 (vista previa del PDF)...'
        & $py -m pip install --user --quiet pypdfium2 | Out-Null
        if ($LASTEXITCODE -ne 0) { Write-Host 'AVISO: no se pudo instalar pypdfium2: no vas a tener vista previa del PDF.' -ForegroundColor Yellow }
    }
    $env:NODES_EXCLUDE = '[]'
    $env:N8N_RESTRICT_FILE_ACCESS_TO = $Proj
    $env:N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS = 'false'
    $env:N8N_DIAGNOSTICS_ENABLED = 'false'
    & n8n.cmd import:workflow --input="$Proj\workflow_cv_ats.json" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'n8n no pudo importar el workflow nuevo' }
    & n8n.cmd publish:workflow --id=cvAtsWorkflow001 | Out-Null

    Copy-Item "$src\VERSION" "$Proj\VERSION" -Force
    Write-Host "Listo: quedó la versión $nueva." -ForegroundColor Green
    exit 10
} catch {
    Write-Host "La actualización falló: $($_.Exception.Message)" -ForegroundColor Yellow
    Write-Host 'Sigo con lo que tenés. Si algo no anda, bajá el zip de nuevo desde Releases en GitHub.'
    exit 0
} finally {
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
