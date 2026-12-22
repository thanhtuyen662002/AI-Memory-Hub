@echo off
cd /d "%~dp0"
chcp 65001 >nul
where node.exe >nul 2>nul || (echo Can cai Node.js 24 de mo tien ich & pause & exit /b 1)
node.exe -e "if (parseInt(process.versions.node) < 24 || /^24\.([01])\./.test(process.versions.node)) process.exit(1)" || (echo Can cap nhat Node.js 24 ban moi nhat & pause & exit /b 1)
node.exe agent\browser-login.mjs
if errorlevel 1 pause
