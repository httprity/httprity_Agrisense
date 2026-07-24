@echo off
REM ─────────────────────────────────────────────────────────────────────────────
REM AgriSense demo launcher — ONE server, PRODUCTION build, pre-warmed.
REM  1. Kills anything already on port 3000 (two dev servers corrupt .next).
REM  2. Builds the production bundle if missing (pass --rebuild to force).
REM  3. Starts `next start` (no dev-mode compile lag on stage).
REM  4. Warms the server and opens the browser.
REM ─────────────────────────────────────────────────────────────────────────────
cd /d "%~dp0"

echo [AgriSense] Stopping any existing server on port 3000...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3000" ^| findstr "LISTENING"') do (
  taskkill /F /PID %%a >nul 2>&1
)

if "%1"=="--rebuild" (
  echo [AgriSense] Forced rebuild...
  rmdir /s /q .next 2>nul
)

if not exist ".next\BUILD_ID" (
  echo [AgriSense] Building production bundle - about a minute...
  call npm run build
  if errorlevel 1 (
    echo [AgriSense] BUILD FAILED - fix errors before the demo!
    pause
    exit /b 1
  )
)

echo [AgriSense] Starting production server...
start /b cmd /c "npm run start"

echo [AgriSense] Warming up...
timeout /t 4 /nobreak >nul
curl -s -o nul http://localhost:3000/api/health
curl -s -o nul http://localhost:3000/
echo [AgriSense] Ready. Opening browser.
start "" http://localhost:3000

echo.
echo [AgriSense] Server running (production). Close this window to keep it alive;
echo             re-run this script any time - it always resets to ONE instance.
pause
