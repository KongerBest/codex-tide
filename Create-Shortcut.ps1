param([switch]$Desktop)
$ErrorActionPreference='Stop'
# Create a launcher shortcut beside this script. Keep official app files intact.
$package=Get-AppxPackage OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1
if(-not $package){throw 'The official ChatGPT Store package was not found.'}
$logo=Join-Path $package.InstallLocation 'assets\Square44x44Logo.targetsize-256_altform-unplated.png'
if(-not(Test-Path -LiteralPath $logo)){$logo=Join-Path $package.InstallLocation 'assets\Square44x44Logo.png'}
Add-Type -AssemblyName System.Drawing
$bitmap=[System.Drawing.Bitmap]::FromFile($logo)
$icon=[System.Drawing.Icon]::FromHandle($bitmap.GetHicon())
$iconFile=Join-Path $PSScriptRoot 'ChatGPT.ico'
$stream=[System.IO.File]::Create($iconFile)
try{$icon.Save($stream)}finally{
  $stream.Close();$icon.Dispose();$bitmap.Dispose()
}
$shell=New-Object -ComObject WScript.Shell
$shortcutFolder=if($Desktop){[Environment]::GetFolderPath('Desktop')}else{$PSScriptRoot}
$shortcutPath=Join-Path $shortcutFolder 'Codex Tide.lnk'
$shortcut=$shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath=Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$shortcut.Arguments='-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "'+(Join-Path $PSScriptRoot 'Launch.ps1')+'" -Quiet'
$shortcut.WorkingDirectory=$PSScriptRoot
$shortcut.IconLocation=$iconFile+',0'
$shortcut.WindowStyle=7
$shortcut.Description='Start the installed official ChatGPT app with a reversible local appearance layer.'
$shortcut.Save()
Write-Output $shortcutPath
