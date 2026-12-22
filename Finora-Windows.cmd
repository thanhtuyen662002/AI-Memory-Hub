@echo off
cd /d "%~dp0"
where node.exe >nul 2>nul || goto missing
node.exe agent\finora-open.mjs || pause
exit /b

:missing
rem Accents show correctly only below this line.
chcp 65001 >nul
echo Máy này chưa có Node.js. Tải bản 24 trở lên tại https://nodejs.org, cài xong rồi mở lại tệp này.
pause
