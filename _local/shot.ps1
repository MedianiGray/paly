param(
  [Parameter(Mandatory=$true)][string]$Url,
  [Parameter(Mandatory=$true)][string]$Out,
  [int]$W = 1000,
  [int]$H = 900,
  [int]$Wait = 40,
  [int]$Budget = 0
)
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $edge)) { $edge = "C:\Program Files\Microsoft\Edge\Application\msedge.exe" }
$Out = [System.IO.Path]::GetFullPath($Out)
if (Test-Path -LiteralPath $Out) { [System.IO.File]::Delete($Out) }
$prof = Join-Path $env:TEMP ("edge-shot-" + [guid]::NewGuid().ToString("N").Substring(0,8))
$log  = Join-Path $env:TEMP ("edge-shot-" + [guid]::NewGuid().ToString("N").Substring(0,8) + ".log")
$edgeArgs = @(
  "--headless=new","--disable-gpu","--no-sandbox","--hide-scrollbars","--no-first-run",
  "--disable-extensions","--disable-background-networking","--mute-audio",
  "--force-device-scale-factor=1",
  "--user-data-dir=$prof",
  "--window-size=$W,$H",
  "--enable-logging=stderr","--log-level=3",
  "--screenshot=$Out"
)
if ($Budget -gt 0) { $edgeArgs += "--virtual-time-budget=$Budget" }
$edgeArgs += $Url

# 用 cmd 的重定向把 stderr 落文件，避免 stdout/stderr 管道缓冲区写满导致子进程阻塞
$argLine = ($edgeArgs | ForEach-Object { '"' + $_ + '"' }) -join ' '
$cmdLine = '"' + $edge + '" ' + $argLine + ' > "' + $log + '" 2>&1'
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $env:ComSpec
$psi.Arguments = '/s /c "' + $cmdLine + '"'
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true
$p = [System.Diagnostics.Process]::Start($psi)
$exited = $p.WaitForExit($Wait * 1000)
if (-not $exited) {
  # 杀整棵进程树，避免 renderer 变孤儿吃 CPU
  & taskkill.exe /F /T /PID $p.Id 2>&1 | Out-Null
  try { $p.WaitForExit(3000) | Out-Null } catch {}
}
Start-Sleep -Milliseconds 500
if (Test-Path -LiteralPath $prof) { try { Remove-Item -LiteralPath $prof -Recurse -Force -ErrorAction SilentlyContinue } catch {} }
if (Test-Path -LiteralPath $log) { try { Remove-Item -LiteralPath $log -Force -ErrorAction SilentlyContinue } catch {} }
if ((Test-Path -LiteralPath $Out) -and ((Get-Item -LiteralPath $Out).Length -gt 1000)) {
  "SHOT True $((Get-Item -LiteralPath $Out).Length)"
} else {
  "SHOT False 0"
}
