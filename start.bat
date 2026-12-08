@echo off
REM Moniteur Réseau - Script de lancement

echo.
echo ======================================
echo   MONITEUR RESEAU - Ping 8.8.8.8
echo ======================================
echo.

REM Vérifier si Node.js est installé
node --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Node.js n'est pas installé!
    echo Téléchargez-le depuis: https://nodejs.org/
    pause
    exit /b 1
)

REM Vérifier si les dépendances sont installées
if not exist "node_modules" (
    echo 📦 Installation des dépendances...
    call npm install
    if errorlevel 1 (
        echo ❌ Erreur lors de l'installation!
        pause
        exit /b 1
    )
)

REM Afficher les informations
echo ✅ Prêt à démarrer!
echo.
echo 🚀 Lancement du serveur...
echo 🌐 Accédez à: http://localhost:3000
echo.
echo 📊 Le moniteur affichera:
echo    - Ping en temps réel vers 8.8.8.8
echo    - Graphiques interactifs
echo    - Détection des coupures réseau
echo    - Statistiques complètes
echo.
echo Appuyez sur Ctrl+C pour arrêter le serveur.
echo.

REM Lancer le serveur
npm start
pause
