@echo off
cd /d "%~dp0"
echo =====================================
echo       PRIPYAT CHESS - BUILD EXE
echo =====================================
echo.
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js / npm introuvable. Installe Node.js LTS puis relance ce fichier.
  pause
  exit /b 1
)
echo Installation des dependances...
npm install
if errorlevel 1 (
  echo Echec de npm install.
  pause
  exit /b 1
)
echo.
echo Construction de l'installateur Windows...
npm run build:win
if errorlevel 1 (
  echo Echec de la construction.
  pause
  exit /b 1
)
echo.
echo Termine ! Cherche Pripyat-Chess-Setup-1.0.0.exe dans le dossier release.
pause
