@echo off
rem Doble clic para publicar tus cambios en internet.
cd /d "%~dp0"
call npx --yes wrangler@4 deploy
pause
