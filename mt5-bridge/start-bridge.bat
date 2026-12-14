@echo off
title Pulse Terminal - MT5 bridge
cd /d "%~dp0"
python -c "import MetaTrader5" 2>nul || (
  echo Installing the MetaTrader5 Python package...
  python -m pip install MetaTrader5 || (echo Python is needed: https://www.python.org/downloads/ & pause & exit /b 1)
)
rem To use a specific MT5 when several are open, add for example:
rem   --terminal "C:\Program Files\MetaTrader 5 EXNESS\terminal64.exe"
start "" cmd /c "timeout /t 4 >nul & start http://127.0.0.1:8777/"
python mt5_bridge.py %*
pause
