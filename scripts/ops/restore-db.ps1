<#
.SYNOPSIS
  Restore database PostgreSQL ChatCuy dari file backup .sql ke container Docker.
.EXAMPLE
  .\scripts\ops\restore-db.ps1 -BackupFile backups\chatcuy-20261201-220000.sql
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,
  [string]$Container = "chatcuy-postgres-1",
  [string]$DbUser = "chatcuy_admin",
  [string]$DbName = "chatcuy",
  [switch]$Force
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupFile)) {
  throw "[restore-db] File backup tidak ditemukan: $BackupFile"
}

if (-not $Force) {
  $confirm = Read-Host "Restore '$BackupFile' ke database '$DbName' di container '$Container'? Data saat ini akan ditimpa. Ketik YES untuk lanjut"
  if ($confirm -ne "YES") {
    Write-Host "[restore-db] Dibatalkan."
    exit 0
  }
}

Write-Host "[restore-db] Menyalin $BackupFile ke container $Container ..."
docker cp $BackupFile "${Container}:/tmp/restore.sql"

Write-Host "[restore-db] Menjalankan restore ..."
docker exec $Container psql -v ON_ERROR_STOP=1 -U $DbUser -d $DbName -f /tmp/restore.sql
docker exec $Container rm -f /tmp/restore.sql

Write-Host "[restore-db] Selesai. Verifikasi RLS dan fungsi database sebelum membuka trafik."
