@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Create-Shortcut.ps1" -Desktop
if errorlevel 1 pause
