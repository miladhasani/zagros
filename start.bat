@echo off
setlocal
cd /d "%~dp0"

rem Port 3000 is used by another app on this machine.
set PORT=3001

netstat -ano | findstr /C:":%PORT% " | findstr /C:"LISTENING" >nul
if not errorlevel 1 (
  echo Zagros is already running at http://localhost:%PORT%
  start "" http://localhost:%PORT%
  exit /b 0
)

echo Starting the database...
docker compose up -d db
if errorlevel 1 (
  echo Docker is not running. Starting Docker Desktop...
  call :start_docker
  if errorlevel 1 (
    echo Could not start Docker. Open Docker Desktop, then run this script again.
    pause
    exit /b 1
  )
  docker compose up -d db
  if errorlevel 1 (
    echo Could not start Postgres.
    pause
    exit /b 1
  )
)

echo.
echo Zagros: http://localhost:%PORT%
echo Close this window to stop the dev server.
echo.
start "" cmd /c "timeout /t 5 /nobreak >nul & start http://localhost:%PORT%"
npm.cmd run dev -- -p %PORT%
exit /b %errorlevel%

:start_docker
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
  start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
) else if exist "%LocalAppData%\Programs\Docker\Docker\Docker Desktop.exe" (
  start "" "%LocalAppData%\Programs\Docker\Docker\Docker Desktop.exe"
) else if exist "%LocalAppData%\Programs\DockerDesktop\Docker Desktop.exe" (
  start "" "%LocalAppData%\Programs\DockerDesktop\Docker Desktop.exe"
) else (
  echo Docker Desktop was not found.
  exit /b 1
)
echo Waiting for Docker...
for /l %%i in (1,1,30) do (
  docker info >nul 2>&1 && exit /b 0
  timeout /t 2 /nobreak >nul
)
exit /b 1
