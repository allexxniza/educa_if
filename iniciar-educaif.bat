@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao foi encontrado. Instale o Node.js para iniciar o EducaIF.
  pause
  exit /b 1
)

node serve.mjs
