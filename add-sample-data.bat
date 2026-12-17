@echo off
cd /d "%~dp0backend"
echo Adding sample guides, tourists and tours...
node scripts\seedSampleData.js
echo.
pause
