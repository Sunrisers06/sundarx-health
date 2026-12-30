@echo off
title SundarX Health
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is missing. Install it from https://nodejs.org and try again. & pause & exit /b 1)
curl -s -m 3 http://127.0.0.1:3000/api/config 2>nul | find "mode" >nul && (start "" http://localhost:3000 & exit /b 0)
if not exist node_modules call npm.cmd install
echo Starting SundarX Health. Keep this window open while you use it.
start "" /min cmd /c "for /l %%i in (1,1,60) do (curl -s -m 2 http://127.0.0.1:3000/api/config | find "mode" >nul && start "" http://localhost:3000 && exit) & ping -n 2 127.0.0.1 >nul"
call npm.cmd run dev
echo.
echo SundarX Health has stopped.
pause
