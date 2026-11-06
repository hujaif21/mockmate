@echo off
title MockMate AI Server
cd /d "%~dp0"
echo ===================================================
echo           Starting MockMate AI Server
echo ===================================================
echo.
echo Opening: http://localhost:3000
echo (Keep this window open while using MockMate)
echo.

:: Open default browser to home page
start "" http://localhost:3000/index.html

:: Start Python HTTP Server
python -m http.server 3000
pause

