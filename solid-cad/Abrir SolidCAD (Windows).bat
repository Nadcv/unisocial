@echo off
title SolidCAD
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Falta o Node.js. Instale a versao LTS em https://nodejs.org e volte a abrir este ficheiro.
  pause
  exit /b 1
)
if not exist node_modules (
  echo A instalar o SolidCAD pela primeira vez, aguarde...
  call npm install
)
echo A abrir o SolidCAD no navegador. Feche esta janela para o desligar.
call npx vite --open
pause
