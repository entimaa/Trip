@echo off
cd /d "%~dp0"
echo Adding uploads folder to GitHub...
git add .gitignore backend/uploads
git commit -m "Track backend/uploads (guide photos, tour images and videos)"
git push
echo.
pause
