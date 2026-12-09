const express = require('express');
const WebSocket = require('ws');
const http = require('http');
const ping = require('ping');
const path = require('path');
const os = require('os');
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

// Données avancées de monitoring
const pingData = {
  timestamps: [],
  latencies: [],
  packetLoss: [],
  status: [],
  jitter: [],
  maxPoints: 120
};

let lastLatency = 0;
let lastStatus = 'online';
let outageCount = 0;
let consecutiveFailures = 0;
let totalTests = 0;
let successfulTests = 0;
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

// Calculer le jitter (variation de latence)
function calculateJitter() {
  if (pingData.latencies.length < 2) return 0;
  
  const recentLatencies = pingData.latencies.slice(-10);
  let sumDifferences = 0;
  
  for (let i = 1; i < recentLatencies.length; i++) {
    sumDifferences += Math.abs(recentLatencies[i] - recentLatencies[i - 1]);
  }
  
  return Math.round(sumDifferences / (recentLatencies.length - 1));
}

// Ajouter un point de données
function addDataPoint(latency, alive, packetLoss) {
  const now = new Date();
  const timeStr = now.toLocaleTimeString('fr-FR');
  const status = alive ? 'online' : 'offline';
  const jitter = calculateJitter();
  
  totalTests++;
  if (alive && packetLoss === 0) {
    successfulTests++;
    consecutiveFailures = 0;
  } else {
    consecutiveFailures++;
  }
  
  // Détecter les coupures
  if (lastStatus === 'online' && status === 'offline') {
    outageCount++;
    console.log(`⚠️  COUPURE DÉTECTÉE! #${outageCount} à ${timeStr}`);
  }
  
  // Fin de coupure
  if (lastStatus === 'offline' && status === 'online') {
    console.log(`✅ Connexion rétablie à ${timeStr}`);
  }
  
  lastStatus = status;
  lastLatency = latency;
  
  pingData.timestamps.push(timeStr);
  pingData.latencies.push(latency);
  pingData.packetLoss.push(packetLoss);
  pingData.status.push(status);
  pingData.jitter.push(jitter);
  
  // Garder seulement les N derniers points
  if (pingData.timestamps.length > pingData.maxPoints) {
    pingData.timestamps.shift();
    pingData.latencies.shift();
    pingData.packetLoss.shift();
    pingData.status.shift();
    pingData.jitter.shift();
  }
  
  return {
    timestamp: timeStr,
    latency,
    packetLoss,
    status,
    jitter,
    outageCount,
    consecutiveFailures,
    uptime: totalTests > 0 ? Math.round((successfulTests / totalTests) * 100) : 0,
    history: {
      timestamps: pingData.timestamps,
      latencies: pingData.latencies,
      packetLoss: pingData.packetLoss,
      status: pingData.status,
      jitter: pingData.jitter
    }
  };
}

// Calculer les statistiques
function getStats() {
  if (pingData.latencies.length === 0) {
    return { 
      min: 0, 
      max: 0, 
      avg: 0, 
      current: 0,
      jitterAvg: 0,
      jitterMax: 0
    };
  }
  
  const latencies = pingData.latencies.filter(l => l > 0);
  const jitters = pingData.jitter.filter(j => j >= 0);
  
  if (latencies.length === 0) {
    return { 
      min: 0, 
      max: 0, 
      avg: 0, 
      current: 0,
      jitterAvg: 0,
      jitterMax: 0
    };
  }
  
  return {
    min: Math.min(...latencies),
    max: Math.max(...latencies),
    avg: Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length),
    current: latencies[latencies.length - 1] || 0,
    jitterAvg: jitters.length > 0 ? Math.round(jitters.reduce((a, b) => a + b, 0) / jitters.length) : 0,
    jitterMax: jitters.length > 0 ? Math.max(...jitters) : 0
  };
}

// Obtenir les informations système
function getSystemInfo() {
  return {
    platform: os.platform(),
    hostname: os.hostname(),
    uptime: Math.floor(process.uptime()),
    memory: {
      free: Math.round(os.freemem() / 1024 / 1024),
      total: Math.round(os.totalmem() / 1024 / 1024)
    }
  };
}

// Loop de monitoring - Ping chaque seconde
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
  const systemInfo = getSystemInfo();
  
  // Envoyer aux clients WebSocket
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify({
        ...data,
        stats,
        systemInfo,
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
    totalTests,
    successfulTests,
    uptime: totalTests > 0 ? Math.round((successfulTests / totalTests) * 100) : 0,
    systemInfo: getSystemInfo(),
    lastSuccessAt,
    targets: targetResults,
    availability: availabilityStore.getAvailability(),
    outages: outageJournal.getOutages()
  }));
});

// Afficher les statistiques toutes les minutes
setInterval(() => {
  const stats = getStats();
  const uptimePercent = totalTests > 0 ? Math.round((successfulTests / totalTests) * 100) : 0;
  console.log('\n📊 === STATISTIQUES (dernière minute) ===');
  console.log(`Latence moyenne: ${stats.avg}ms (min: ${stats.min}ms, max: ${stats.max}ms)`);
  console.log(`Jitter moyen: ${stats.jitterAvg}ms`);
  console.log(`Total de pings: ${totalTests} | Uptime: ${uptimePercent}%`);
  console.log(`Coupures détectées: ${outageCount}`);
  console.log('=====================================\n');
}, 60000);

// Démarrer le serveur
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || undefined;
server.listen(PORT, HOST, () => {
  console.log(`\n🚀 ========================================`);
  console.log(`📊 Moniteur Réseau Avancé`);
  console.log(`🌐 http://localhost:${PORT}`);
  console.log(`🏓 Ping vers 8.8.8.8, 1.1.1.1 et 9.9.9.9`);
  console.log(`⏱️  Intervalle: 1 seconde`);
  console.log(`🔄 Historique: 2 minutes`);
  console.log(`🚀 ========================================\n`);
});
