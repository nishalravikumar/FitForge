# Builds the offline FitForge APK (release build) signed with your own private key, and copies it to FitForge.apk.
#   -Emulator  also includes x86_64 libraries and saves FitForge-emulator.apk (for a PC emulator only).
#   -Public    leaves out the optional Indian food model and saves FitForge-public.apk (the build to share publicly;
#              see THIRD_PARTY_NOTICES.md for why).
param([switch]$Emulator, [switch]$Public)
# Needs: the Android SDK with its licences accepted, JDK 17, Node, and your signing key (created once with the keytool
# command printed below if it's missing). Set ANDROID_HOME and JAVA_HOME, or put them in tools\local-paths.ps1
# (not shared), e.g.:   $env:JAVA_HOME = 'C:\path\to\jdk-17'
#
# The key's password is asked for each build. If you choose to remember it, it is saved encrypted with Windows
# (DPAPI): only your Windows account on this PC can read it. Delete password.dpapi to forget it.
$ErrorActionPreference = 'Stop'
$local = Join-Path $PSScriptRoot 'local-paths.ps1'
if (Test-Path $local) { . $local }
if (-not $env:ANDROID_HOME) {
  $env:ANDROID_HOME = @("$env:USERPROFILE\Android\Sdk", "$env:LOCALAPPDATA\Android\Sdk") | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $env:ANDROID_HOME -or -not (Test-Path $env:ANDROID_HOME)) { Write-Output 'BUILD FAILED (set ANDROID_HOME to your Android SDK folder)'; exit 1 }
if (-not $env:JAVA_HOME -or -not (Test-Path "$env:JAVA_HOME\bin\java.exe")) { Write-Output 'BUILD FAILED (set JAVA_HOME to a JDK 17 folder)'; exit 1 }
$env:Path = "C:\Program Files\nodejs;$env:JAVA_HOME\bin;" + $env:Path
$env:NODE_ENV = 'production'
$env:EXPO_NO_TELEMETRY = '1'
$root = Split-Path $PSScriptRoot

$keyDir = Join-Path $env:USERPROFILE '.fitforge-keys'
$keystore = Join-Path $keyDir 'fitforge-release.jks'
$savedPw = Join-Path $keyDir 'password.dpapi'
if (-not (Test-Path $keystore)) {
  Write-Output "No signing key found at $keystore. Create it once with:"
  Write-Output "  New-Item -ItemType Directory -Force '$keyDir'"
  Write-Output "  & '$env:JAVA_HOME\bin\keytool.exe' -genkeypair -storetype PKCS12 -keystore '$keystore' -alias fitforge -keyalg RSA -keysize 4096 -validity 10000 -dname 'CN=FitForge, O=Personal'"
  Write-Output "BUILD FAILED (no signing key)"
  exit 1
}

if (Test-Path $savedPw) {
  $secure = Get-Content $savedPw | ConvertTo-SecureString
} else {
  $secure = Read-Host 'Signing key password' -AsSecureString
  if ((Read-Host 'Remember it on this PC, encrypted for your Windows account? (y/N)') -match '^[yY]') {
    $secure | ConvertFrom-SecureString | Set-Content $savedPw
  }
}
# the JS bundle and its assets are made fresh every time, so a public build never carries files from a full one
foreach ($d in 'assets', 'res') {
  Remove-Item (Join-Path $root "android\app\build\generated\$d\createBundleReleaseJsAndAssets") -Recurse -Force -ErrorAction SilentlyContinue
}
if ($Public) { $env:FITFORGE_NO_INDIAN_MODEL = '1' } else { Remove-Item Env:FITFORGE_NO_INDIAN_MODEL -ErrorAction SilentlyContinue }
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $env:FITFORGE_KEYSTORE = $keystore
  $env:FITFORGE_KEY_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  Set-Location (Join-Path $root 'android')
  # Gradle's project cache lives outside the project: some Windows setups (antivirus, a space in the path) block its renames
  $abiArgs = if ($Emulator) { @('-PwithX86=true', '-PreactNativeArchitectures=armeabi-v7a,arm64-v8a,x86_64') } else { @() }
  & .\gradlew.bat assembleRelease --console=plain --project-cache-dir (Join-Path $env:USERPROFILE '.ffgradle') @abiArgs
  $code = $LASTEXITCODE
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  Remove-Item Env:FITFORGE_KEY_PASSWORD -ErrorAction SilentlyContinue
  Remove-Item Env:FITFORGE_KEYSTORE -ErrorAction SilentlyContinue
  Remove-Item Env:FITFORGE_NO_INDIAN_MODEL -ErrorAction SilentlyContinue
}
if ($code -ne 0) {
  Write-Output "BUILD FAILED ($code). If it says the keystore password was incorrect, delete $savedPw (if present) and run again."
  exit $code
}
$apk = 'app\build\outputs\apk\release\app-release.apk'
if (-not (Test-Path $apk)) { Write-Output 'BUILD FAILED (the APK was not signed)'; exit 1 }
$outName = if ($Emulator) { 'FitForge-emulator.apk' } elseif ($Public) { 'FitForge-public.apk' } else { 'FitForge.apk' }
$out = Join-Path $root $outName
Copy-Item $apk $out -Force
# SHA-256 checksum next to the APK (the usual "sha256sum" format), to publish with it so people can check their download
$hash = (Get-FileHash $out -Algorithm SHA256).Hash.ToLower()
[IO.File]::WriteAllText("$out.sha256", "$hash  $outName`n")
Write-Output "SHA-256: $hash"
Write-Output "APK READY: $out"
