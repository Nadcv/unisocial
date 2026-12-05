@echo off
title SolidCAD
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta o Node.js. Instale a versao LTS em https://nodejs.org e volte a abrir este ficheiro. & pause & exit /b 1)
node "scripts\iniciar.mjs" %* || pause & exit /b
