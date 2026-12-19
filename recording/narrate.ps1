param([string]$OutDir)
Add-Type -AssemblyName System.Speech
$scenes=Get-Content -Raw -Encoding UTF8 "$PSScriptRoot/scenes.json" | ConvertFrom-Json
for ($i=0;$i -lt $scenes.Count;$i++){
 $voice=New-Object System.Speech.Synthesis.SpeechSynthesizer
 $voice.SelectVoice('Microsoft Zira Desktop')
 $voice.Rate=1
 $voice.SetOutputToWaveFile((Join-Path $OutDir "$i.wav"))
 $voice.Speak($scenes[$i][3])
 $voice.Dispose()
}
