@echo off
cd /d "%~dp0"
where node.exe >nul 2>nul || (echo Can cai Node.js 24 cho tien ich Windows & pause & exit /b 1)
node.exe agent\finora-open.mjs || pause
