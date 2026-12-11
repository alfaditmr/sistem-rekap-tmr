@echo off
title Backup Paket Web App Lokal - Sistem Rekap STSU TMR
cd /d "%~dp0"

echo ============================================================
echo   BACKUP PAKET WEB APP LOKAL (.ZIP)
echo   Mengemas seluruh kode sumber, build dist, rules, dan dokumentasi
echo   (tanpa node_modules dan .git agar ukuran file ringan)
echo ============================================================
echo.

if not exist "backup_lokal_webapp" mkdir "backup_lokal_webapp"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ts = Get-Date -Format 'yyyyMMdd_HHmm'; " ^
  "$dest = Join-Path (Get-Location) ('backup_lokal_webapp\webapp_sistem_rekap_tmr_' + $ts + '.zip'); " ^
  "$tmp = Join-Path $env:TEMP ('tmr_pkg_' + $ts); " ^
  "if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }; " ^
  "New-Item -ItemType Directory -Path $tmp | Out-Null; " ^
  "$items = @('src','public','dist','index.html','package.json','package-lock.json','vite.config.js','vercel.json','firestore.rules','SECURITY_GUIDE.md','DOKUMENTASI_LOGIC_SISTEM.md','README.md','JALANKAN_LOKAL.bat','BACKUP_WEBAPP_LOKAL.bat','.gitignore'); " ^
  "foreach ($it in $items) { if (Test-Path $it) { Copy-Item -Path $it -Destination (Join-Path $tmp $it) -Recurse -Force } }; " ^
  "Compress-Archive -Path (Join-Path $tmp '*') -DestinationPath $dest -Force; " ^
  "Remove-Item -Recurse -Force $tmp; " ^
  "$mb = [math]::Round((Get-Item $dest).Length / 1MB, 2); " ^
  "Write-Host ('[SUKSES] Arsip backup Web App berhasil dibuat: ' + $dest + ' (' + $mb + ' MB)') -ForegroundColor Green"

echo.
echo Tip: Salin file .zip di folder "backup_lokal_webapp" beserta file .json dari
echo      menu "Pusat Cadangan" ke Harddisk Eksternal atau Google Drive Dinas.
echo.
pause
