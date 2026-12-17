@echo off
cd /d "%~dp0backend"
echo Adding 5 guides and 10 tours waiting for admin approval...
node scripts\seedPendingData.js
echo.
pause
