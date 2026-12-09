# 📊 Moniteur Réseau en Temps Réel

Une interface web complète pour surveiller votre connexion Internet en temps réel avec visualisation des données via des graphiques interactifs.

## ✨ Fonctionnalités

✅ **Ping en Temps Réel** - Pings vers 8.8.8.8, 1.1.1.1 et 9.9.9.9 environ chaque seconde
✅ **Graphiques en direct** - Visualisation de la latence, perte de paquets, disponibilité et statuts
✅ **Détection des Coupures** - Alerte automatique et comptage des interruptions réseau
✅ **Journal des coupures** - Début, rétablissement et durée conservés après redémarrage
✅ **Alertes facultatives** - Notification navigateur et son lors d'une nouvelle coupure de la cible principale
✅ **Statistiques Globales** - Min/Max/Moyenne de latence et uptime en pourcentage
✅ **WebSocket en Temps Réel** - Mise à jour instantanée sans rechargement
✅ **Interface Moderne** - Design responsif avec animations fluides
✅ **Historique 2 Minutes** - Conserve les 120 dernières secondes de données

## 📊 Données Affichées

### Statut Réseau
- **Indicateur en temps réel** - 🟢 En ligne ou 🔴 Hors ligne
- **Latence Actuelle** - Délai en millisecondes
- **Perte de Paquets** - Pourcentage de perte
- **Nombre de Coupures** - Total des interruptions détectées

### Graphiques
1. **Latence, perte de paquets et jitter** - Courbes superposées : latence et jitter en ms à gauche, perte en % à droite. Chaque courbe peut être masquée. Le jitter utilise les paires réussies parmi les 10 dernières mesures ; la latence et le jitter ne sont pas tracés pendant une sonde sans réponse.
2. **Disponibilité** - Graphique donut montrant le ratio online/offline
3. **Statut au Fil du Temps** - Historique des périodes en ligne/hors ligne

### Statistiques
- Latence minimale
- Latence maximale
- Latence moyenne
- Uptime en pourcentage
- Durée de la coupure en cours, plus longue coupure terminée et nombre de coupures par jour (date locale du navigateur)
- Jitter : moyenne des écarts absolus entre deux mesures réussies consécutives parmi les 10 dernières mesures ; indisponible si la dernière sonde échoue ou si aucune paire valide n'existe
- Date et heure de la dernière réponse réussie depuis le démarrage du serveur (non conservées au redémarrage)
- Disponibilité de 8.8.8.8 sur 24 heures et 7 jours : réponses réussies divisées par le nombre de mesures réellement effectuées ; les périodes sans surveillance ne sont pas comptées
- Durée moyenne des coupures terminées dans le journal ; les coupures en cours sont exclues

## 🚀 Installation et Lancement

### Prérequis
- Node.js (v18.18+)
- npm ou yarn

### Installation

```bash
cd C:\diag
npm install
```

### Lancement

```bash
npm start
```

Cette commande compile l'interface React, puis démarre le serveur sur `http://localhost:3000`. Le guide est accessible depuis l'en-tête et l'export depuis le bouton situé près des cibles sur le tableau de bord.

### Développement

Dans deux terminaux distincts :

```bash
npm run dev:server
```

```bash
npm run dev
```

Ouvrez l'adresse affichée par Vite (habituellement `http://localhost:5173`). Les changements de l'interface sont rechargés automatiquement. Vite transmet les connexions WebSocket au serveur Node sur le port 3000 ; si vous définissez `PORT`, utilisez la même valeur dans les deux terminaux. Ne lancez pas `npm start` et `npm run dev:server` simultanément avec le même journal.

React Strict Mode vérifie le montage et le nettoyage des composants en développement ; une connexion WebSocket peut donc être ouverte puis immédiatement remplacée au démarrage.

Pour vérifier le projet :

```bash
npm test
npm run lint
npm run build
```

Les tests comprennent le serveur, les calculs, l'interface React et le proxy de développement. ESLint vérifie les sources de l'interface.
Pour reformater la feuille de style, utilisez `npm run format:css`.

### Tablette Android avec Termux

1. Installez [Termux depuis F-Droid](https://f-droid.org/packages/com.termux/) et copiez l'archive `pulse-termux.zip` dans le dossier Téléchargements de la tablette. L'archive ne contient pas les données collectées sur le PC.
2. Dans Termux, autorisez l'accès aux fichiers et installez Node.js et unzip :

   ```sh
   termux-setup-storage
   pkg update
   pkg install nodejs-lts unzip
   ```

3. Créez un nouveau dossier privé, extrayez l'archive, puis installez les dépendances Android. Ne copiez pas le dossier `node_modules` du PC :

   ```sh
   mkdir ~/pulse-monitor
   unzip ~/storage/downloads/pulse-termux.zip -d ~/pulse-monitor
   cd ~/pulse-monitor
   npm ci --omit=dev
   ```

   Si le dossier existe déjà, ne l'écrasez pas : il peut contenir votre historique.
4. Vérifiez que le ping fonctionne sans droits root, puis démarrez le serveur limité à la tablette :

   ```sh
   ping -c 1 -W 2 8.8.8.8
   termux-wake-lock
   HOST=127.0.0.1 node server.js
   ```

   Ouvrez ensuite `http://127.0.0.1:3000` dans le navigateur de la tablette. L'interface précompilée est incluse dans l'archive ; `npm start` reconstruit l'interface et nécessite les dépendances de développement.

5. Pour arrêter, revenez dans Termux, appuyez sur Ctrl+C, puis exécutez `termux-wake-unlock`. Aux lancements suivants, utilisez uniquement `cd ~/pulse-monitor`, `termux-wake-lock` et `HOST=127.0.0.1 node server.js`.

Le journal et les mesures sont enregistrés dans le dossier privé de Termux. Android peut suspendre ou arrêter Termux, notamment avec les restrictions de batterie ; le verrou de veille réduit ce risque sans garantir une surveillance continue. Désactivez les restrictions de batterie pour Termux si votre tablette le permet et vérifiez que le serveur fonctionne toujours après une mise en veille. Après un redémarrage de la tablette, relancez-le manuellement. Les alertes navigateur exigent aussi un onglet ouvert et peuvent être suspendues en arrière-plan.

Certaines versions d'Android ou configurations réseau peuvent interdire le ping ICMP. Si la commande de vérification affiche une erreur de permission, la surveillance ICMP ne fonctionnera pas sur cet appareil sans modification de sa configuration ; l'application signale l'erreur au lieu de l'enregistrer comme une coupure.

## 🌐 Utilisation

1. Ouvrez votre navigateur et allez sur **http://localhost:3000**
2. L'interface affichera immédiatement :
   - Le statut de votre connexion
   - Les graphiques se mettront à jour en temps réel
   - Les coupures de 8.8.8.8 seront détectées et affichées
3. Pour recevoir les alertes, cliquez sur le bouton **Alertes** près des cibles et autorisez les notifications si le navigateur le demande. Cliquez à nouveau pour les désactiver. Le son dépend aussi des autorisations du navigateur. Les alertes restent actives pendant la navigation dans l'application tant que cet onglet reste ouvert ; elles doivent être réactivées après rechargement.

Le tableau de bord, le guide et l'export sont accessibles aux chemins `/`, `/guide` et `/export`. La navigation ne recharge pas la page. Les anciens liens `/guide.html` et `/export.html` sont redirigés vers les nouvelles adresses.

## 📈 Interprétation des Données

### Latence
- **< 20ms** : Excellent
- **20-50ms** : Très bon
- **50-100ms** : Bon
- **> 100ms** : Problème potentiel

### Perte de Paquets
- **0%** : Parfait
- **0-1%** : Bon
- **1-5%** : Acceptable
- **> 5%** : Problème à investiguer

### Disponibilité
- **100%** : Connexion stable
- **95-99%** : Quelques coupures
- **< 95%** : Problème de stabilité

## 🏗️ Architecture

```
server.js          - Backend Express + WebSocket utilisé par les commandes npm
server-advanced.js - Variante autonome avec statistiques système ; non utilisée par défaut
src/
  ├── main.jsx     - Point d'entrée React
  ├── App.jsx      - Assemblage des pages et des hooks
  ├── components/  - Composants communs
  ├── hooks/       - Connexion WebSocket et alertes
  ├── pages/       - Tableau de bord, export et guide
  ├── metrics.mjs  - Calculs des indicateurs
  └── style.css    - Styles de l'interface
dist/              - Interface compilée par Vite
package.json       - Dépendances
```

### Technologies
- **Backend** : Express.js, WebSocket (ws), Ping (ping)
- **Frontend** : React, Wouter, Vite, CSS et graphiques SVG
- **Communication** : WebSocket pour le temps réel

Les deux serveurs partagent le même journal et les mêmes mesures : ne les exécutez pas simultanément dans le même dossier.

## 🔧 Personnalisation

### Cibles de ping
Les trois cibles sont 8.8.8.8, 1.1.1.1 et 9.9.9.9. La première est la cible principale utilisée pour les coupures, les alertes et les statistiques.

### Changer l'intervalle de ping
Par défaut : 1 seconde. Modifiez le `setInterval(..., 1000)` dans `server.js`

### Changer le nombre de points d'historique
Modifiez `maxPoints` dans `server.js` (actuellement : 120 points = 2 minutes)

### Changer le port
Utilisez la variable d'environnement `PORT` :
```bash
set PORT=8080
npm start
```

## 📱 Responsive
L'interface s'adapte automatiquement à tous les appareils :
- Ordinateurs de bureau (1400px+)
- Tablettes
- Smartphones

## 🐛 Dépannage

### Le ping ne fonctionne pas
- Vérifiez votre connexion Internet
- Vérifiez que 8.8.8.8 est accessible sur votre réseau
- Vérifiez les pare-feu

### Le serveur ne démarre pas
```bash
# Vérifiez le port 3000
netstat -ano | findstr :3000

# Utilisez un autre port
set PORT=3001
npm start
```

### Les graphiques ne se mettent pas à jour
- Vérifiez la console du navigateur (F12)
- Vérifiez la connexion WebSocket
- Recharger la page (F5)

## 📄 Fichiers de Données

Les 120 dernières mesures sont conservées en mémoire et perdues au redémarrage. La page Exporter permet de les télécharger en JSON, CSV, HTML ou TXT.

Le journal des coupures est enregistré dans `data/outages.json` et conservé au redémarrage. Il est exportable en JSON ou CSV depuis la page Exporter. Une coupure commence à la première sonde sans réponse ; elle se termine à la première sonde réussie. Ces horaires sont des détections, et non les instants exacts de coupure et de rétablissement. Une réponse ne garantit pas une stabilité durable. La cible peut aussi être inaccessible sans que toute la connexion Internet soit coupée. Comparer les trois cibles donne un indice, mais ne permet pas de diagnostiquer la cause avec certitude.

Les résultats de chaque sonde vers la cible principale sont enregistrés dans `data/observations/` pour calculer les disponibilités glissantes sur 24 heures et 7 jours, y compris après redémarrage. Ces valeurs ne couvrent que les mesures collectées depuis l'activation de cette fonction ; aucune mesure n'est inventée pour les périodes antérieures ou les arrêts du serveur. Les fichiers de journées UTC entièrement antérieures à la fenêtre de 7 jours sont supprimés automatiquement.

Le serveur ne peut pas détecter les coupures pendant son arrêt. Si une coupure était déjà en cours, elle reste ouverte au redémarrage et sera clôturée à la prochaine réponse ; sa durée inclut alors la période sans surveillance. Le compteur du tableau de bord reste propre à la session en cours. Ne lancez pas plusieurs serveurs utilisant le même journal simultanément.

## 🎨 Thème

L'interface utilise un thème sombre. Vous pouvez personnaliser les couleurs dans `src/style.css`.

## 📝 Logs Console

Le serveur affiche les coupures détectées et les erreurs, sans afficher chaque mesure.

## 🔒 Sécurité

Cette application fonctionne en local. Pour une utilisation en production :
- Ajoutez une authentification
- Utilisez HTTPS/WSS
- Validez et sanitizez toutes les entrées
- Implementez des limites de taux (rate limiting)

## 📞 Support

Pour plus d'informations sur les pings réseau, consultez :
- [Google Public DNS](https://developers.google.com/speed/public-dns)
- [Icmp Protocol](https://en.wikipedia.org/wiki/Internet_Control_Message_Protocol)

---

**Bon monitoring ! 📊**
