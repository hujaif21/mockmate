@echo off
set "PAGE=%~dp0login.html"
set "FLAGS=--autoplay-policy=no-user-gesture-required --user-data-dir=%TEMP%\mockmate-voice-profile --no-first-run --no-default-browser-check"
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%EDGE%" ( start "" "%EDGE%" %FLAGS% "%PAGE%" & exit /b )
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if exist "%CHROME%" ( start "" "%CHROME%" %FLAGS% "%PAGE%" & exit /b )
echo Edge or Chrome was not found. Open login.html manually.
pause