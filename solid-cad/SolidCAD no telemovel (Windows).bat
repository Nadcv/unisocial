@echo off
title SolidCAD (PC + telemovel)
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta o Node.js. Instale a versao LTS em https://nodejs.org e volte a abrir este ficheiro. & pause & exit /b 1)
rem Desliga a "Edicao rapida" desta janela: um clique nela deixava o programa parado (titulo "Selecionar").
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s='[DllImport(\"kernel32.dll\")] public static extern IntPtr GetStdHandle(int h); [DllImport(\"kernel32.dll\")] public static extern bool GetConsoleMode(IntPtr h, out int m); [DllImport(\"kernel32.dll\")] public static extern bool SetConsoleMode(IntPtr h, int m);'; $k=Add-Type -MemberDefinition $s -Name C -Namespace SolidCadConsole -PassThru; $h=$k::GetStdHandle(-10); $m=0; [void]$k::GetConsoleMode($h,[ref]$m); [void]$k::SetConsoleMode($h,(($m -band (-bnot 0x40)) -bor 0x80))" >nul 2>nul
node "scripts\iniciar.mjs" --telemovel %* || pause & exit /b
