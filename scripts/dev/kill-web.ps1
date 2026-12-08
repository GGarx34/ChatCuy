# Kill proses yang menempati port 4080 (web dev lama).
$connections = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 4080 -State Listen -ErrorAction SilentlyContinue
if (-not $connections) { Write-Output "port 4080 bebas"; exit 0 }
$pids = $connections | Select-Object -ExpandProperty OwningProcess -Unique
foreach ($p in $pids) {
  $proc = Get-Process -Id $p -ErrorAction SilentlyContinue
  if ($proc) {
    Write-Output ("kill {0} :: {1}" -f $p, $proc.Path)
    Stop-Process -Id $p -Force
  }
}
