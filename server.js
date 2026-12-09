const express = require('express');
const WebSocket = require('ws');
const http = require('http');
const ping = require('ping');
const path = require('path');
const { createOutageJournal } = require('./outage-journal');
const { createAvailabilityStore } = require('./availability-store');
const { probeAndroid } = require('./android-ping');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const outageJournal = createOutageJournal(path.join(__dirname, 'data', 'outages.json'));
const availabilityStore = createAvailabilityStore(path.join(__dirname, 'data', 'observations'));
const targets = ['8.8.8.8', '1.1.1.1', '9.9.9.9'];
let targetResults = targets.map(host => ({ host, status: 'pending', latency: null }));

// Servir l'interface React et conserver les anciennes adresses.
const frontend = path.join(__dirname, 'dist');
app.get(['/guide.html', '/export.html'], (req, res) => {
  const query = req.originalUrl.match(/\?.*$/)?.[0] ?? '';
  res.redirect(301, req.path.toLowerCase().replace(/\.html\/?$/, '') + query);
});
app.get(['/guide', '/export'], (req, res) => {
  res.sendFile(path.join(frontend, 'index.html'));
});
app.use(express.static(frontend));

// Données de monitoring
const pingData = {
  timestamps: [],
  latencies: [],
  packetLoss: [],
  status: [],
  maxPoints: 120 // Garder 2 minutes d'historique (1 point par seconde)
};

let lastStatus = 'online';
let outageCount = 0;
let lastSuccessAt = null;

// Fonction pour faire un ping
async function doPing(host) {
  try {
    if (process.platform === 'android') return await probeAndroid(host);
    const res = await ping.promise.probe(host, {
      numeric_stamp: true,
      timeout: 2
    });
    
    return {
      time: res.time || 0,
      alive: res.alive,
      min: res.min || 0,
      max: res.max || 0,
      avg: res.avg || 0,
      packetLoss: res.packetLoss || 0
    };
  } catch (err) {
    if (process.platform === 'android') throw err;
    console.error('Erreur ping:', err.message);
    return {
      time: 0,
      alive: false,
      min: 0,
      max: 0,
      avg: 0,
      packetLoss: 100
    };
  }
}

// Ajouter un point de données
function addDataPoint(latency, alive, packetLoss) {
  const now = new Date().toLocaleTimeString('fr-FR');
  const status = alive ? 'online' : 'offline';
  
  // Détecter les coupures
  if (lastStatus === 'online' && status === 'offline') {
    outageCount++;
    console.log(`⚠️  Coupure détectée! Total: ${outageCount}`);
  }
  lastStatus = status;
  
  pingData.timestamps.push(now);
  pingData.latencies.push(latency);
  pingData.packetLoss.push(packetLoss);
  pingData.status.push(status);
  
  // Garder seulement les N derniers points
  if (pingData.timestamps.length > pingData.maxPoints) {
    pingData.timestamps.shift();
    pingData.latencies.shift();
    pingData.packetLoss.shift();
    pingData.status.shift();
  }
  
  return {
    timestamp: now,
    latency,
    packetLoss,
    status,
    outageCount,
    history: {
      timestamps: pingData.timestamps,
      latencies: pingData.latencies,
      packetLoss: pingData.packetLoss,
      status: pingData.status
    }
  };
}

// Calculer les statistiques
function getStats() {
  if (pingData.latencies.length === 0) {
    return { min: 0, max: 0, avg: 0, current: 0 };
  }
  
  const latencies = pingData.latencies.filter(l => l > 0);
  if (latencies.length === 0) {
    return { min: 0, max: 0, avg: 0, current: 0 };
  }
  
  return {
    min: Math.min(...latencies),
    max: Math.max(...latencies),
    avg: Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length),
    current: latencies[latencies.length - 1] || 0
  };
}

// Loop de monitoring - Ping toutes les secondes
let pingInProgress = false;
setInterval(async () => {
  if (pingInProgress) return;
  pingInProgress = true;
  let probes;
  try {
    probes = await Promise.all(targets.map(async host => ({ result: await doPing(host), observedAt: new Date() })));
  } catch (error) {
    console.error(`Surveillance arrêtée : ${error.message}`);
    process.exit(1);
  }
  const { result, observedAt } = probes[0];
  let journalChanged;
  try {
    journalChanged = outageJournal.record(result.alive, observedAt);
    availabilityStore.record(result.alive, observedAt.getTime());
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  if (result.alive) lastSuccessAt = observedAt.toISOString();
  targetResults = probes.map(({ result: probe }, index) => ({
    host: targets[index], status: probe.alive ? 'online' : 'offline', latency: probe.alive ? probe.time : null
  }));
  const availability = availabilityStore.getAvailability();
  const data = addDataPoint(result.time, result.alive, result.packetLoss);
  const stats = getStats();
  
  // Envoyer aux clients WebSocket
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify({
        ...data,
        stats,
        lastSuccessAt,
        targets: targetResults,
        availability,
        ...(journalChanged ? { outages: outageJournal.getOutages() } : {})
      }));
    }
  });
  
  pingInProgress = false;
}, 1000);

// WebSocket connection
wss.on('connection', (ws) => {
  // Envoyer les données historiques au nouveau client
  ws.send(JSON.stringify({
    type: 'init',
    history: pingData,
    stats: getStats(),
    outageCount,
    lastSuccessAt,
    targets: targetResults,
    availability: availabilityStore.getAvailability(),
    outages: outageJournal.getOutages()
  }));
});

// Démarrer le serveur
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || undefined;
server.listen(PORT, HOST, () => {
  console.log(`\n🚀 Moniteur réseau lancé sur http://localhost:${PORT}`);
  console.log('📊 Surveillance de 8.8.8.8, 1.1.1.1 et 9.9.9.9 en cours...\n');
});
