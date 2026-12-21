@echo off
cd /d "%~dp0"
node agent\open.mjs
if errorlevel 1 pause
