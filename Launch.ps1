param([switch]$Restore,[switch]$Quiet)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$port = 9336
try {
  $nodeCommand = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue
  $nodePath = if ($nodeCommand) { $nodeCommand.Source } else { $null }
  if (-not $nodePath) {
    $runtimes = Join-Path $env:LOCALAPPDATA 'OpenAI\Codex\runtimes\cua_node'
    $nodePath = Get-ChildItem -LiteralPath $runtimes -Directory -ErrorAction SilentlyContinue |
      ForEach-Object { Join-Path $_.FullName 'bin\node.exe' } |
      Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  }
  if (-not $nodePath) { throw 'Node.js 22+ was not found. No application was changed.' }
  $env:PATH = (Split-Path -Parent $nodePath) + ";" + $env:PATH
  $major = [int]((& $nodePath --version) -replace '^v(\d+).*','$1')
  if ($major -lt 22) { throw 'Node.js 22+ is required.' }
  $stateFile = Join-Path $PSScriptRoot '.runtime.json'
  if ($Restore) {
    if (Test-Path -LiteralPath $stateFile) {
      $state = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
      $helper = Get-CimInstance Win32_Process -Filter "ProcessId=$($state.pid)" -ErrorAction SilentlyContinue
      # Stop only our own verified helper; never stop ChatGPT or another Node process.
      if ($helper -and $helper.ExecutablePath -eq $nodePath -and
          $helper.CommandLine.Contains((Join-Path $PSScriptRoot 'bridge.mjs'))) {
        [IO.File]::WriteAllText((Join-Path $PSScriptRoot '.tide-stop'),[string]$state.pid)
        Wait-Process -Id $state.pid -Timeout 12 -ErrorAction SilentlyContinue
        if(Get-Process -Id $state.pid -ErrorAction SilentlyContinue){throw 'Please wait for the wallpaper helper to exit, then retry.'}
      }
    }
    & $nodePath (Join-Path $PSScriptRoot 'bridge.mjs') --restore
    if ($LASTEXITCODE -ne 0) { throw 'Restore could not connect. Close ChatGPT and reopen it from its usual icon.' }
    Write-Host 'Official appearance restored. Local video and preferences are preserved.'
    exit 0
  }
  # Starting twice must not create competing background helpers.
  if (Test-Path -LiteralPath $stateFile) {
    $state = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
    $helper = Get-CimInstance Win32_Process -Filter "ProcessId=$($state.pid)" -ErrorAction SilentlyContinue
    if ($helper -and $helper.ExecutablePath -eq $nodePath -and
        $helper.CommandLine.Contains((Join-Path $PSScriptRoot 'bridge.mjs'))) {
      Write-Host 'Liquid glass is already running. Use the Appearance button in ChatGPT.'
      exit 0
    }
  }
  $package = Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1
  if (-not $package) { throw 'The official OpenAI.Codex Store package was not found.' }
  $appPath = Join-Path $package.InstallLocation 'app\ChatGPT.exe'
  if (-not (Test-Path -LiteralPath $appPath)) { throw 'The installed application structure has changed. No files were modified.' }
  $running = @(Get-Process ChatGPT -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $appPath })
  if ($running.Count -gt 0) {
    throw 'Please save your input and fully exit ChatGPT first, then run this launcher again. This launcher will not close it for you.'
  }
  $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback,$port)
  try { $listener.Start() } finally { $listener.Stop() }
  # Launch the installed official application with its existing profile.
  # No auth files, package files, app.asar or user project settings are changed.
  Start-Process -FilePath $appPath -ArgumentList @('--remote-debugging-address=127.0.0.1',"--remote-debugging-port=$port")
  $ready = $false
  for ($i=0; $i -lt 75; $i++) {
    try { $null = Invoke-RestMethod -Uri "http://127.0.0.1:$port/json/version" -TimeoutSec 1; $ready=$true; break } catch { Start-Sleep -Milliseconds 400 }
  }
  if (-not $ready) { throw 'This application did not expose the local appearance connection. The official app was left unchanged.' }
# Optional wallpaper integration. Never bundle a user's installation paths.
$engine = Get-Process -Name wallpaper64 -ErrorAction SilentlyContinue | Where-Object { $_.Path } | Select-Object -First 1
if ($engine) { $env:TIDE_WE_DIR = Split-Path -Parent $engine.Path }
$encoder = Get-Command ffmpeg.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if ($encoder) { $env:TIDE_FFMPEG = $encoder.Source }

  $argsList = @('"' + (Join-Path $PSScriptRoot 'bridge.mjs') + '"')
  $helper = Start-Process -FilePath $nodePath -ArgumentList $argsList -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $PSScriptRoot 'appearance.log') `
    -RedirectStandardError (Join-Path $PSScriptRoot 'appearance-error.log')
  Start-Sleep -Seconds 3
  if ($helper.HasExited) { throw 'The appearance helper stopped. See appearance.log.' }
  Write-Host 'Appearance helper started. Move your pointer to reveal Appearance at the bottom right of ChatGPT.'
} catch {
  if ($Quiet) {
    Add-Type -AssemblyName System.Windows.Forms
    [void][System.Windows.Forms.MessageBox]::Show($_.Exception.Message,'ChatGPT appearance')
  } else {
    Write-Host $_.Exception.Message -ForegroundColor Yellow
  }
  exit 1
}
