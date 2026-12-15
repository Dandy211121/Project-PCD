@echo off
REM Menjalankan server backend (FastAPI) di http://127.0.0.1:8000
cd /d "%~dp0Backend"
if not exist ".venv\Scripts\python.exe" (
    echo [1/2] Membuat virtual environment Python...
    python -m venv .venv || goto :gagal
    echo [2/2] Memasang library Python, butuh internet dan beberapa menit...
    ".venv\Scripts\python.exe" -m pip install --upgrade pip
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto :gagal
)
echo Server backend berjalan di http://127.0.0.1:8000  (tekan Ctrl+C untuk berhenti)
".venv\Scripts\python.exe" main.py
pause
exit /b

:gagal
echo Gagal menyiapkan backend. Pastikan Python 3.10 atau lebih baru sudah terpasang dan tercantum di PATH.
pause
