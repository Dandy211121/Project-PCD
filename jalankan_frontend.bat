@echo off
REM Menjalankan tampilan web (React + Vite) di http://localhost:5173
cd /d "%~dp0frontend"
if not exist "node_modules" (
    echo Memasang library JavaScript, butuh internet dan 1-2 menit...
    call npm install || goto :gagal
)
echo Buka http://localhost:5173 di browser  (tekan Ctrl+C untuk berhenti)
call npm run dev -- --port 5173 --strictPort
pause
exit /b

:gagal
echo Gagal menyiapkan frontend. Pastikan Node.js 20.19 atau lebih baru sudah terpasang.
pause
