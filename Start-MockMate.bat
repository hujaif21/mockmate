@echo off
title MockMate AI Server (FastAPI + Cloud-to-Local Fallback)
cd /d "%~dp0"
echo ===================================================
echo     Starting MockMate AI Server (Backend Router)
echo ===================================================
echo.
echo Opening: http://localhost:3000
echo (Keep this window open while using MockMate)
echo.

:: Open default browser to home page
start "" http://localhost:3000/index.html

:: Start Python Unified Server
python server.py
pause
