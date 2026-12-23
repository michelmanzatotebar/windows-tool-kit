@echo off
setlocal
chcp 65001 >nul

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0Especificacoes CPU.ps1" -Modo Resumo
exit /b %errorlevel%
