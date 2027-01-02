param(
  [ValidateSet('debug', 'release')]
  [string]$Variant = 'debug'
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "=== [1/5] Setting Android / Java environment ===" -ForegroundColor Cyan
if (-not $env:ANDROID_HOME) {
  $candidateSdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
  if (Test-Path $candidateSdk) {
    $env:ANDROID_HOME = $candidateSdk
    $env:ANDROID_SDK_ROOT = $candidateSdk
  }
}
if (-not $env:JAVA_HOME) {
  $javacCmd = Get-Command javac -ErrorAction SilentlyContinue
  if ($javacCmd) {
    $env:JAVA_HOME = Split-Path -Parent (Split-Path -Parent $javacCmd.Source)
  }
}
Write-Host "ANDROID_HOME = $env:ANDROID_HOME"
Write-Host "JAVA_HOME    = $env:JAVA_HOME"

$pkg = Get-Content (Join-Path $ProjectRoot 'package.json') -Raw | ConvertFrom-Json
$version = $pkg.version

Write-Host "=== [2/5] Building Web bundle ===" -ForegroundColor Cyan
& npm.cmd run typecheck
if ($LASTEXITCODE -ne 0) { throw "Typecheck failed" }
& npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Web build failed" }

Write-Host "=== [3/5] Syncing Capacitor Android project ===" -ForegroundColor Cyan
& npx.cmd cap sync android
if ($LASTEXITCODE -ne 0) { throw "Capacitor sync failed" }

Write-Host "=== [4/5] Compiling Android APK ($Variant) ===" -ForegroundColor Cyan
Push-Location (Join-Path $ProjectRoot 'android')
try {
  $task = if ($Variant -eq 'release') { 'assembleRelease' } else { 'assembleDebug' }
  $initScript = Join-Path $ProjectRoot 'scripts\aliyun-mirrors.init.gradle'
  & .\gradlew.bat $task --init-script $initScript --no-daemon
  if ($LASTEXITCODE -ne 0) { throw "Gradle $task failed" }
} finally {
  Pop-Location
}

Write-Host "=== [5/5] Archiving & verifying APK ===" -ForegroundColor Cyan
$apkDir = Join-Path $ProjectRoot 'dist-apk'
New-Item -ItemType Directory -Force -Path $apkDir | Out-Null

$apkPattern = if ($Variant -eq 'release') { 'app-release*.apk' } else { 'app-debug.apk' }
$sourceApk = Get-ChildItem (Join-Path $ProjectRoot "android\app\build\outputs\apk\$Variant") -Filter $apkPattern | Select-Object -First 1
if (-not $sourceApk) { throw "Built APK not found in outputs\apk\$Variant" }

$destApk = Join-Path $apkDir "LifeRPG-v$version-$Variant.apk"
Copy-Item $sourceApk.FullName $destApk -Force

$latestApk = Join-Path $apkDir "LifeRPG-latest-$Variant.apk"
Copy-Item $sourceApk.FullName $latestApk -Force

$sizeMB = [Math]::Round((Get-Item $destApk).Length / 1MB, 2)
$apkSha256 = (Get-FileHash -Path $destApk -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Host "SUCCESS: $destApk ($sizeMB MB)" -ForegroundColor Green
Write-Host "LATEST : $latestApk" -ForegroundColor Green
Write-Host "SHA-256: $apkSha256" -ForegroundColor Green

$apksigner = Get-ChildItem (Join-Path $env:ANDROID_HOME 'build-tools') -Recurse -Filter 'apksigner.bat' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
if ($apksigner) {
  Write-Host "Verifying signature with $($apksigner.FullName)..."
  & $apksigner.FullName verify --print-certs $destApk
}
