# Toren Yonetim baslatici
#   Baslat.bat bu dosyayi calistirir. Sunucuyu acar, paneli laptop ekraninda,
#   sahneyi (varsa) ikinci ekranda / projeksiyonda tam ekran acar.
#   -SadeceSahne : sadece sahne penceresini projeksiyonda acar (panelden "Projeksiyonda ac").
# Not: Windows PowerShell 5.1 uyumlulugu icin bu dosyada Turkce karakter kullanilmaz.
param([switch]$SadeceSahne, [int]$Port = 5050)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Base = "http://localhost:$Port"
Add-Type -AssemblyName System.Windows.Forms

function Find-Browser {
  $edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe")
  $chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe")
  foreach ($p in $edge) { if ($p -and (Test-Path $p)) { return @{ Path = $p; Edge = $true } } }
  foreach ($p in $chrome) { if ($p -and (Test-Path $p)) { return @{ Path = $p; Edge = $false } } }
  return $null
}

function Test-Server {
  try { Invoke-WebRequest "$Base/api/bootstrap" -UseBasicParsing -TimeoutSec 2 | Out-Null; return $true } catch { return $false }
}

function Wait-Server {
  for ($i = 0; $i -lt 60; $i++) { if (Test-Server) { return $true }; Start-Sleep -Milliseconds 500 }
  return $false
}

function Open-Stage($browser) {
  $target = [System.Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary } | Select-Object -First 1
  $profileDir = Join-Path $Root 'data\tarayici-sahne'
  # --use-fake-ui-for-media-stream: kamera izni sorusu projeksiyonda gorunmesin (yalniz bu ayri profilde)
  $flags = @("--user-data-dir=`"$profileDir`"", "--app=$Base/sahne", '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--no-first-run', '--no-default-browser-check', '--disable-features=Translate')
  if ($target) {
    $b = $target.Bounds
    $flags += @("--window-position=$($b.X),$($b.Y)", "--window-size=$($b.Width),$($b.Height)", '--kiosk')
    if ($browser.Edge) { $flags += '--edge-kiosk-type=fullscreen' }
  } else {
    # Tek ekran: kiosk acilmaz ki gorevli panele donebilsin
    $flags += '--window-size=1280,720'
    Write-Host 'Ikinci ekran (projeksiyon) bulunamadi. Sahne normal pencerede acildi.' -ForegroundColor Yellow
  }
  Start-Process -FilePath $browser.Path -ArgumentList $flags | Out-Null
}

$browser = Find-Browser
if (-not $browser) {
  Write-Host 'Edge/Chrome bulunamadi; varsayilan tarayici kullanilacak. Sahnede bir kez tiklamaniz gerekir.' -ForegroundColor Yellow
}

if ($SadeceSahne) {
  if (-not (Wait-Server)) { exit 1 }
  if ($browser) { Open-Stage $browser } else { Start-Process "$Base/sahne" | Out-Null }
  exit 0
}

if (-not (Test-Server)) {
  $portableNode = Join-Path $Root 'node\node.exe'
  if ((Test-Path $portableNode) -and (Test-Path (Join-Path $Root 'dist\server.js'))) {
    $cmd = "`"$portableNode`" dist\server.js"
  } else {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Write-Host 'Node.js bulunamadi. Paketlenmis surumu kullanin.' -ForegroundColor Red; exit 1 }
    if (-not (Test-Path (Join-Path $Root 'dist\web\index.html'))) { Write-Host 'Arayuz derleniyor...'; npm run build | Out-Host }
    $cmd = 'npx tsx server/index.ts'
  }
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', "title Toren Yonetim Sunucusu - kapatirsaniz program durur && $cmd" -WorkingDirectory $Root -WindowStyle Minimized | Out-Null
  Write-Host 'Sunucu baslatiliyor...'
  if (-not (Wait-Server)) { Write-Host 'Sunucu acilamadi. Kucultulmus sunucu penceresindeki hataya bakin.' -ForegroundColor Red; exit 1 }
}

if (-not $browser) {
  Start-Process "$Base/panel" | Out-Null
  Write-Host 'Sahne icin paneldeki "Projeksiyonda ac" dugmesini kullanin.' -ForegroundColor Yellow
  exit 0
}

$panelProfile = Join-Path $Root 'data\tarayici-panel'
Start-Process -FilePath $browser.Path -ArgumentList @("--user-data-dir=`"$panelProfile`"", "--app=$Base/panel", '--start-maximized', '--no-first-run', '--no-default-browser-check') | Out-Null

if (([System.Windows.Forms.Screen]::AllScreens).Count -gt 1) { Open-Stage $browser }
else { Write-Host 'Projeksiyon bagli degil. Bagladiktan sonra paneldeki "Projeksiyonda ac" dugmesine basin.' -ForegroundColor Yellow }
