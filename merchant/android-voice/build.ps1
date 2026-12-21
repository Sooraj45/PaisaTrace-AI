# Build a signed release with Android SDK 36. The signing directory stays outside the source tree.
param(
  [Parameter(Mandatory)] [string]$BuildTools,
  [Parameter(Mandatory)] [string]$AndroidJar,
  [Parameter(Mandatory)] [string]$JavaHome,
  [Parameter(Mandatory)] [string]$OutputDirectory,
  [Parameter(Mandatory)] [string]$SigningDirectory
)
$ErrorActionPreference = 'Stop'
$javaBin = Join-Path $JavaHome 'bin'
$src = $PSScriptRoot
$null = New-Item -ItemType Directory -Force -Path $OutputDirectory
$null = New-Item -ItemType Directory -Force -Path $SigningDirectory
$out = Join-Path (Resolve-Path $OutputDirectory) ([guid]::NewGuid().ToString('N'))
$sign = (Resolve-Path $SigningDirectory).Path
$project = (Resolve-Path (Join-Path $src '..\..')).Path
if ($sign.StartsWith($project, [StringComparison]::OrdinalIgnoreCase) -or $out.StartsWith($project, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Choose build and signing directories outside the repository.'
}
$null = New-Item -ItemType Directory -Path "$out\classes", "$out\dex"
$tools = (Resolve-Path $BuildTools).Path
$platform = (Resolve-Path $AndroidJar).Path
$apk = Join-Path $out 'Saathi-Merchant-1.1.0.apk'
function Invoke-AndroidBuildStep {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Build failed at $Program ($LASTEXITCODE)" }
}
Invoke-AndroidBuildStep "$tools\aapt2.exe" @('compile','--dir',"$src\res",'-o',"$out\resources.zip")
Invoke-AndroidBuildStep "$tools\aapt2.exe" @('link','-o',"$out\resources.apk",'-I',$platform,'--manifest',"$src\AndroidManifest.xml",'-A',"$src\assets","$out\resources.zip")
$sources = @(Get-ChildItem "$src\src" -Filter '*.java' -Recurse -File | Select-Object -ExpandProperty FullName)
Invoke-AndroidBuildStep "$javaBin\javac.exe" (@('--release','8','-encoding','UTF-8','-g:none','-classpath',$platform,'-d',"$out\classes") + $sources)
# Run permission checks against the actual compiled permission helper. Android test doubles
# are isolated in a different directory that D8 never reads.
$null = New-Item -ItemType Directory -Path "$out\test"
$tests = @(Get-ChildItem "$src\test" -Filter '*.java' -Recurse -File | Select-Object -ExpandProperty FullName)
Invoke-AndroidBuildStep "$javaBin\javac.exe" (@('--release','11','-encoding','UTF-8','-classpath',"$out\classes",'-d',"$out\test") + $tests)
Invoke-AndroidBuildStep "$javaBin\java.exe" @('-cp',"$out\classes;$out\test",'app.saathi.merchant.voice.Check')
$classes = @(Get-ChildItem "$out\classes" -Filter '*.class' -Recurse -File | Select-Object -ExpandProperty FullName)
Invoke-AndroidBuildStep "$javaBin\java.exe" (@('-Xmx384m','-cp',"$tools\lib\d8.jar",'com.android.tools.r8.D8','--release','--lib',$platform,'--min-api','26','--output',"$out\dex") + $classes)
Invoke-AndroidBuildStep "$javaBin\jar.exe" @('--update','--file',"$out\resources.apk",'-C',"$out\dex",'classes.dex')
Invoke-AndroidBuildStep "$tools\zipalign.exe" @('-p','4',"$out\resources.apk","$out\aligned.apk")

# The encrypted password is bound to the current Windows user. Never publish either signing file.
if ($env:OS -ne 'Windows_NT') { throw 'The signing step uses Windows DPAPI.' }
$ks = Join-Path $sign 'Saathi-Voice.p12'
$protected = Join-Path $sign 'Saathi-Voice.dpapi'
if ((Test-Path $ks) -ne (Test-Path $protected)) { throw 'Incomplete signing key pair. Restore the original signing files.' }
try {
    if (Test-Path $ks) {
        $secure = Get-Content -LiteralPath $protected -Raw | ConvertTo-SecureString
        $env:SAATHI_VOICE_KEYPASS = [Net.NetworkCredential]::new('', $secure).Password
    } else {
        $random = New-Object byte[] 32
        [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($random)
        $env:SAATHI_VOICE_KEYPASS = [Convert]::ToBase64String($random)
        $secure = ConvertTo-SecureString -String $env:SAATHI_VOICE_KEYPASS -AsPlainText -Force
        [IO.File]::WriteAllText($protected, ($secure | ConvertFrom-SecureString))
        Invoke-AndroidBuildStep "$javaBin\keytool.exe" @('-genkeypair','-keystore',$ks,'-storetype','PKCS12','-alias','saathi-voice','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Saathi Merchant Voice','-storepass:env','SAATHI_VOICE_KEYPASS','-keypass:env','SAATHI_VOICE_KEYPASS')
    }
    Invoke-AndroidBuildStep "$javaBin\java.exe" @('-jar',"$tools\lib\apksigner.jar",'sign','--ks',$ks,'--ks-key-alias','saathi-voice','--ks-pass','env:SAATHI_VOICE_KEYPASS','--v4-signing-enabled','false','--out',$apk,"$out\aligned.apk")
} finally {
    Remove-Item -LiteralPath Env:SAATHI_VOICE_KEYPASS -ErrorAction SilentlyContinue
}
Invoke-AndroidBuildStep "$tools\zipalign.exe" @('-c','-p','4',$apk)
Invoke-AndroidBuildStep "$javaBin\java.exe" @('-jar',"$tools\lib\apksigner.jar",'verify','--verbose','--print-certs',$apk)
Get-FileHash -LiteralPath $apk | Format-List Algorithm,Hash,Path
