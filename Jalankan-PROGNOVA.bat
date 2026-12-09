@echo off
title PROGNOVA - server lokal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Unduh di https://nodejs.org lalu jalankan file ini lagi.
  pause
  exit /b 1
)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:4321"
node server.mjs --port 4321
pause
