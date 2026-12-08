$lines = Get-Content "Z:\DockerData\ChatCuy\.env"
$pass  = ($lines | Where-Object { $_ -match "^HOST_PROXY_PASS="  }) -replace "^HOST_PROXY_PASS=",""
$user  = ($lines | Where-Object { $_ -match "^HOST_PROXY_USER="  }) -replace "^HOST_PROXY_USER=",""
$port  = ($lines | Where-Object { $_ -match "^HOST_PROXY_PORT="  }) -replace "^HOST_PROXY_PORT=",""
if (-not $port) { $port = "8888" }

# Kill proxy lama
Get-Process -Name node -ErrorAction SilentlyContinue | ForEach-Object {
  try {
    $cmd = (Get-WmiObject Win32_Process -Filter "ProcessId=$($_.Id)").CommandLine
    if ($cmd -match "host-proxy") { Stop-Process -Id $_.Id -Force; "Killed PID $($_.Id)" }
  } catch {}
}

# Tulis wrapper yang baca .env sendiri supaya tidak tergantung env shell
$wrapper = @"
process.env.HOST_PROXY_PASS = '$pass';
process.env.HOST_PROXY_USER = '$user';
process.env.HOST_PROXY_PORT = '$port';
require('./scripts/dev/host-proxy.cjs');
"@
$wrapper | Set-Content "Z:\DockerData\ChatCuy\_proxy_run.cjs"

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName  = "node"
$psi.Arguments = "_proxy_run.cjs"
$psi.WorkingDirectory = "Z:\DockerData\ChatCuy"
$psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Minimized
$psi.UseShellExecute = $true
[System.Diagnostics.Process]::Start($psi) | Out-Null
Start-Sleep -Seconds 2
"Proxy dimulai: user=$user port=$port"
