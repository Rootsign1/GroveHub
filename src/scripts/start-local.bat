@echo off
chcp 65001 >nul
title GroveHub Local Server
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-local.ps1"
pause
