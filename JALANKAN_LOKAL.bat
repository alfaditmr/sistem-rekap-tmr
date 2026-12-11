@echo off
title Sistem Rekap STSU TMR - Server Web App Lokal
cd /d "%~dp0"

echo ============================================================
echo   SISTEM REKAP STSU - TAMAN MARGASATWA RAGUNAN
echo   Menjalankan Web App Lokal (Backup / Darurat Tanpa Vercel)
echo ============================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Node.js belum terpasang di komputer ini.
  echo Silakan instal Node.js LTS dari https://nodejs.org lalu jalankan ulang.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [INFO] Memasang paket dependensi lokal pertama kali...
  call npm install
)

if not exist "dist\index.html" (
  echo [INFO] Membangun paket produksi aplikasi...
  call npm run build
)

echo.
echo [SIAP] Aplikasi akan terbuka otomatis di: http://localhost:4173
echo [LAN]  PC lain di 1 jaringan kantor dapat mengakses lewat IP LAN komputer ini port 4173.
echo [INFO] Jangan tutup jendela ini selama aplikasi sedang dipakai.
echo.

start "" http://localhost:4173
call npx vite preview --host --port 4173
pause
