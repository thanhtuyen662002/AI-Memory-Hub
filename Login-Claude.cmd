@echo off
cd /d "%~dp0"
set "CC=node_modules\@anthropic-ai\claude-code-win32-x64\claude.exe"
"%CC%" auth status --json >nul 2>&1
if errorlevel 1 "%CC%" auth login
if errorlevel 1 (pause & exit /b 1)
"%CC%"
