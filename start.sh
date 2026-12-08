#!/bin/bash
# Script de démarrage pour macOS/Linux

echo ""
echo "╔════════════════════════════════════════════════════════╗"
echo "║      📊 Moniteur Réseau - Démarrage                    ║"
echo "╚════════════════════════════════════════════════════════╝"
echo ""

# Vérifier si Node.js est installé
if ! command -v node &> /dev/null; then
    echo "❌ Node.js n'est pas installé!"
    echo "📥 Téléchargez-le depuis: https://nodejs.org/"
    exit 1
fi

echo "✅ Node.js détecté: $(node --version)"
echo ""

# Vérifier si les dépendances sont installées
if [ ! -d "node_modules" ]; then
    echo "📦 Installation des dépendances..."
    npm install
    if [ $? -ne 0 ]; then
        echo "❌ Erreur lors de l'installation!"
        exit 1
    fi
fi

echo ""
echo "✅ Prêt à démarrer!"
echo ""
echo "🚀 Lancement du serveur..."
echo "🌐 Accédez à: http://localhost:3000"
echo ""
echo "📊 Le moniteur affichera:"
echo "   - Ping en temps réel vers 8.8.8.8"
echo "   - Graphiques interactifs"
echo "   - Détection des coupures réseau"
echo "   - Statistiques complètes"
echo ""
echo "Appuyez sur Ctrl+C pour arrêter le serveur."
echo ""

npm start
