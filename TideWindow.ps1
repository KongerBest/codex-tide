$ErrorActionPreference='Stop'
Add-Type -Path (Join-Path $PSScriptRoot 'TideWindow.cs')
for($i=0;$i -lt 18;$i++){
 foreach($p in (Get-Process wallpaper64 -ErrorAction SilentlyContinue)){
 if($p.Path -eq (Join-Path $env:TIDE_WE_DIR 'wallpaper64.exe') -and [TideWindow]::Move($p.Id)){exit 0}
 }
 Start-Sleep -Milliseconds 120
}
exit 1
