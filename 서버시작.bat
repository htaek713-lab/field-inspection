@echo off
chcp 65001 >nul
title 정비안전팀 현장점검 관리시스템 - 공유 서버
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [안내] Node.js가 설치되어 있지 않습니다.
  echo        https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행하세요.
  echo.
  pause
  exit /b 1
)

set PORT=8080
if not "%~1"=="" set PORT=%~1

start "" /b cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%/share.html"
node server\server.js %PORT%
echo.
echo 서버가 종료되었습니다.
pause
