@echo off
REM AR-SYSTEM one-click update: pull latest code, keep local settings, restart web on port 3001
set APP_DIR=D:\SYS\AR-SYSTEM
cd /d %APP_DIR%

echo [1/5] Stopping old web service...
docker rm -f ar-web >nul 2>&1
taskkill /F /IM node.exe >nul 2>&1

echo [2/5] Pulling latest code...
set ENV_BACKUP=%TEMP%\ar-system-env-%RANDOM%-%RANDOM%.tmp
if not exist .env (
  echo *** Local .env is missing. Update stopped. ***
  if "%~1"=="--remote" exit /b 1
  pause
  exit /b 1
)
copy /y .env "%ENV_BACKUP%" >nul
if errorlevel 1 exit /b 1
git pull
set PULL_RESULT=%errorlevel%
copy /y "%ENV_BACKUP%" .env >nul
if errorlevel 1 (
  echo *** Could not restore local .env. Web startup stopped. ***
  if "%~1"=="--remote" exit /b 1
  pause
  exit /b 1
)
del "%ENV_BACKUP%" >nul 2>&1
if not "%PULL_RESULT%"=="0" (
  echo.
  echo *** git pull failed. Please send this screen for troubleshooting. ***
  if "%~1"=="--remote" exit /b 1
  pause
  exit /b 1
)

echo [3/5] Keeping existing local database settings...
if not exist .env (
  echo *** Local .env is missing. Update stopped; no settings were overwritten. ***
  if "%~1"=="--remote" exit /b 1
  pause
  exit /b 1
)

echo [4/5] Installing packages...
call npm install
if errorlevel 1 (
  echo.
  echo *** npm install failed. Please send this screen for troubleshooting. ***
  if "%~1"=="--remote" exit /b 1
  pause
  exit /b 1
)
if exist node_modules\.vite rmdir /s /q node_modules\.vite

echo [4b] Updating local database columns...
call "%~dp0update-local-database.bat"
if errorlevel 1 (
  echo *** Database update failed. Web startup stopped to avoid incomplete data. ***
  if "%~1"=="--remote" exit /b 1
  pause
  exit /b 1
)

echo [5/5] Starting web on port 3001...
start "AR-SYSTEM WEB" /min powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -NoExit -Command "cd '%APP_DIR%'; Get-Content -LiteralPath '.env' | ForEach-Object { if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2].Trim().Trim([char]34).Trim([char]39), 'Process') } }; if (-not $env:SUPABASE_URL) { $env:SUPABASE_URL=$env:VITE_SUPABASE_URL }; if (-not $env:SUPABASE_PUBLISHABLE_KEY) { $env:SUPABASE_PUBLISHABLE_KEY=$env:VITE_SUPABASE_PUBLISHABLE_KEY }; npm.cmd run dev -- --port 3001 --host --strictPort"

echo.
echo Done. Open http://192.168.0.2:3001 and press Ctrl+F5
if "%~1"=="--remote" exit /b 0
pause
