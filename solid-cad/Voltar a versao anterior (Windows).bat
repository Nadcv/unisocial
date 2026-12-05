@echo off
title SolidCAD - voltar a uma versao anterior
cd /d "%~dp0"
node "scripts\iniciar.mjs" --voltar || pause & exit /b
