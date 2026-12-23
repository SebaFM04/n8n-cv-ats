# Textos de las ventanas en el idioma del usuario: el elegido en la página o, si no eligió, el de Windows. Los usan instalar.ps1 y actualizar.ps1:
#   . "$PSScriptRoot\scripts\textos.ps1"
#   T 'actualizar.al_dia' @{ version = 'v1.2.3' }
# Lo que falta en un idioma sale en inglés y, si no, en español (igual que textos.js). CV_IDIOMA fuerza uno, para las pruebas.
$script:CvTextos = @()
try { [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false } catch { }   # sin consola no hace falta
& {
    $raiz = Split-Path $PSScriptRoot
    $leer = { param($c) if ($c -match '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$' -and (Test-Path "$raiz\idiomas\$c.json")) { try { [IO.File]::ReadAllText("$raiz\idiomas\$c.json") | ConvertFrom-Json } catch { } } }
    $pedido = $env:CV_IDIOMA
    if (-not $pedido -and (Test-Path "$raiz\preferencias.json")) { try { $pedido = ([IO.File]::ReadAllText("$raiz\preferencias.json") | ConvertFrom-Json).idioma } catch { } }
    if (-not $pedido -or $pedido -eq 'auto') { $pedido = [Globalization.CultureInfo]::CurrentUICulture.Name }
    foreach ($c in $pedido, ($pedido -split '-')[0]) { $t = & $leer $c; if ($t) { $script:CvTextos = @($t); $env:CV_IDIOMA = $c; break } }
    if (-not $script:CvTextos.Count) { $env:CV_IDIOMA = 'en' }   # lo leen los scripts de Python y de Node que corren después
    foreach ($c in 'en', 'es') { $t = & $leer $c; if ($t) { $script:CvTextos += $t } }
}
function T([string]$clave, $datos = @{}) {
    $texto = $clave
    foreach ($t in $script:CvTextos) { $p = $t.PSObject.Properties[$clave]; if ($p -and $p.Value) { $texto = [string]$p.Value; break } }
    foreach ($k in $datos.Keys) { $texto = $texto.Replace("{$k}", [string]$datos[$k]) }
    $texto
}
