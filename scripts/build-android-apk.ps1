param(
  [switch]$InstallAdb
)

$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$AndroidDir = Join-Path $RootDir "android"
$DistDir = Join-Path $RootDir "dist"
$AssetsPublicDir = Join-Path $AndroidDir "app\src\main\assets\public"

Write-Host "==> Building MIZAN web bundle..." -ForegroundColor Cyan
Push-Location $RootDir
try {
  npm run build
  if ($LASTEXITCODE -ne 0) {
    throw "npm run build failed with exit code $LASTEXITCODE"
  }
} finally {
  Pop-Location
}

if (-not (Test-Path $DistDir)) {
  throw "dist/ folder not found after build."
}

Write-Host "==> Syncing dist/ to Android assets..." -ForegroundColor Cyan
if (Test-Path $AssetsPublicDir) {
  Remove-Item -Recurse -Force $AssetsPublicDir
}
New-Item -ItemType Directory -Force -Path $AssetsPublicDir | Out-Null
Copy-Item -Recurse -Force (Join-Path $DistDir "*") $AssetsPublicDir

# Resolve Java (prefer Android Studio JBR)
$JbrHome = "C:\Program Files\Android\Android Studio\jbr"
if (Test-Path (Join-Path $JbrHome "bin\java.exe")) {
  $env:JAVA_HOME = $JbrHome
}

# Resolve Android SDK
if (-not $env:ANDROID_HOME -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) {
  $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
}

# Resolve Gradle binary
$GradleBat = $null
$GradleCmd = Get-Command gradle -ErrorAction SilentlyContinue
if ($GradleCmd) {
  $GradleBat = $GradleCmd.Source
} else {
  $GradleCandidates = Get-ChildItem "$env:USERPROFILE\.gradle\wrapper\dists" -Recurse -Filter "gradle.bat" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending
  if ($GradleCandidates -and $GradleCandidates.Count -gt 0) {
    $GradleBat = $GradleCandidates[0].FullName
  }
}

if (-not $GradleBat) {
  throw "Gradle binary not found. Install Gradle or open android/ in Android Studio."
}

Write-Host "==> Building Debug APK with $GradleBat ..." -ForegroundColor Cyan
Push-Location $AndroidDir
try {
  & $GradleBat assembleDebug --no-daemon
  if ($LASTEXITCODE -ne 0) {
    throw "Gradle assembleDebug failed with exit code $LASTEXITCODE"
  }
} finally {
  Pop-Location
}

$DebugApk = Join-Path $AndroidDir "app\build\outputs\apk\debug\app-debug.apk"
if (-not (Test-Path $DebugApk)) {
  throw "Expected APK not found at $DebugApk"
}

$RootApk = Join-Path $RootDir "mizan-debug.apk"
Copy-Item -Force $DebugApk $RootApk
Write-Host "==> Debug APK ready:" -ForegroundColor Green
Write-Host "    $DebugApk"
Write-Host "    $RootApk"

if ($InstallAdb) {
  $AdbCmd = Get-Command adb -ErrorAction SilentlyContinue
  $AdbExe = if ($AdbCmd) { $AdbCmd.Source } else { $null }
  if (-not $AdbExe -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe")) {
    $AdbExe = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
  }
  if (-not $AdbExe) {
    throw "adb.exe not found."
  }
  Write-Host "==> Installing via ADB..." -ForegroundColor Cyan
  & $AdbExe install -r $RootApk
  if ($LASTEXITCODE -ne 0) {
    throw "adb install failed with exit code $LASTEXITCODE"
  }
}
