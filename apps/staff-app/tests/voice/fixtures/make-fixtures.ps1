# Makes the speech clips the focused-listening tests use, with the free voices built into Windows
# (Zira and David). 16 kHz, mono, 16-bit, like the microphone recorder. No paid service is used.
# Run from this folder:  powershell -ExecutionPolicy Bypass -File make-fixtures.ps1
# Noise, distance and room echo are mixed in by the tests themselves (tests/voice/room.ts).

Add-Type -AssemblyName System.Speech
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)

$clips = @(
  @{ file = 'zira-amount.wav';   voice = 'Microsoft Zira Desktop';  text = 'Two million naira.' },
  @{ file = 'zira-story.wav';    voice = 'Microsoft Zira Desktop';  text = 'I sent fifty thousand naira yesterday, but it did not arrive.' },
  @{ file = 'zira-name.wav';     voice = 'Microsoft Zira Desktop';  text = 'My name is Ada Okafor.' },
  @{ file = 'zira-date.wav';     voice = 'Microsoft Zira Desktop';  text = 'It was on the twenty seventh of October.' },
  @{ file = 'zira-assisa.wav';   voice = 'Microsoft Zira Desktop';  text = 'Thank you. Could you tell me how much it was, please?' },
  @{ file = 'david-counter.wav'; voice = 'Microsoft David Desktop'; text = 'Please go to counter four.' },
  @{ file = 'david-network.wav'; voice = 'Microsoft David Desktop'; text = 'Next customer, please. The network is slow today.' },
  @{ file = 'david-amount.wav';  voice = 'Microsoft David Desktop'; text = 'It was five hundred thousand naira.' }
)

foreach ($c in $clips) {
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $s.SelectVoice($c.voice)
  $s.SetOutputToWaveFile((Join-Path $PSScriptRoot $c.file), $format)
  $s.Speak($c.text)
  $s.Dispose()
}
Get-ChildItem $PSScriptRoot -Filter *.wav | ForEach-Object { '{0}  {1:N0} KB' -f $_.Name, ($_.Length / 1KB) }
