<#
.SYNOPSIS
  Health check ringkas untuk layanan lokal/staging ChatCuy (API, Web, PostgreSQL, Docker).
.EXAMPLE
  .\scripts\ops\health-check.ps1
#>
param(
  [string]$ApiUrl = "http://127.0.0.1:3000/health",
  [string]$WebUrl = "http://127.0.0.1:4080",
  [string]$PgContainer = "chatcuy-postgres-1"
)

$failed = 0

function Check-Http($name, $url) {
  try {
    $res = Invoke-WebRequest -Uri $url -Method Get -TimeoutSec 5 -UseBasicParsing
    Write-Host "[OK]   $name ($url) -> HTTP $($res.StatusCode)" -ForegroundColor Green
  } catch {
    Write-Host "[FAIL] $name ($url) -> $($_.Exception.Message)" -ForegroundColor Red
    $script:failed++
  }
}

Check-Http "API" $ApiUrl
Check-Http "Web" $WebUrl

try {
  docker exec $PgContainer pg_isready -U chatcuy_admin -d chatcuy | Out-Null
  if ($LASTEXITCODE -eq 0) {
    Write-Host "[OK]   PostgreSQL ($PgContainer) -> ready" -ForegroundColor Green
  } else {
    Write-Host "[FAIL] PostgreSQL ($PgContainer) -> not ready" -ForegroundColor Red
    $failed++
  }
} catch {
  Write-Host "[FAIL] PostgreSQL ($PgContainer) -> $($_.Exception.Message)" -ForegroundColor Red
  $failed++
}

if ($failed -gt 0) {
  Write-Host "`nHealth check selesai dengan $failed kegagalan." -ForegroundColor Red
  exit 1
}

Write-Host "`nSemua layanan sehat." -ForegroundColor Green
exit 0
