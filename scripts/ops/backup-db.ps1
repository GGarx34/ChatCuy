<#
.SYNOPSIS
  Backup database PostgreSQL ChatCuy dari container Docker ke folder backups/.
.EXAMPLE
  .\scripts\ops\backup-db.ps1
#>
param(
  [string]$Container = "chatcuy-postgres-1",
  [string]$DbUser = "chatcuy_admin",
  [string]$DbName = "chatcuy",
  [string]$OutputDir = "backups"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $OutputDir)) {
  New-Item -ItemType Directory -Path $OutputDir | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $OutputDir "chatcuy-$timestamp.sql"

Write-Host "[backup-db] Membuat backup dari container $Container ke $outFile ..."
docker exec $Container pg_dump -U $DbUser -d $DbName --clean --if-exists --no-owner --no-privileges | Out-File -FilePath $outFile -Encoding utf8

$size = (Get-Item $outFile).Length
if ($size -le 0) {
  throw "[backup-db] File backup kosong: $outFile"
}

Write-Host "[backup-db] Selesai: $outFile ($size bytes)"
