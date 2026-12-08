import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { averageCompletedOutage, calculateJitter, dailyOutages, longestCompletedOutage } from './metrics.mjs';
import './style.css';

const emptyHistory = { timestamps: [], latencies: [], packetLoss: [], status: [] };
const pages = [
  { href: '/', label: 'Vue d’ensemble', icon: '◫' },
  { href: '/export.html', label: 'Exporter', icon: '↗' },
  { href: '/guide.html', label: 'Guide', icon: '?' }
];

function useAlerts() {
  const [enabled, setEnabled] = useState({ notification: false, sound: false });
  const [message, setMessage] = useState('');
  const audio = useRef(null);

  async function enable() {
    let notificationRequest;
    try {
      notificationRequest = 'Notification' in window
        ? Notification.requestPermission()
        : Promise.resolve('unsupported');
    } catch (error) {
      notificationRequest = Promise.reject(error);
    }
    let soundRequest;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) throw new Error('Audio non pris en charge.');
      audio.current = audio.current || new AudioContext();
      soundRequest = audio.current.resume();
    } catch (error) {
      soundRequest = Promise.reject(error);
    }
    const [notification, sound] = await Promise.allSettled([notificationRequest, soundRequest]);
    const notificationEnabled = notification.status === 'fulfilled' && notification.value === 'granted';
    const soundEnabled = sound.status === 'fulfilled' && audio.current?.state === 'running';
    setEnabled({ notification: notificationEnabled, sound: soundEnabled });
    const issues = [];
    if (!notificationEnabled) issues.push('Notifications refusées ou indisponibles dans ce navigateur.');
    if (!soundEnabled) issues.push('Son indisponible ou bloqué par le navigateur.');
    setMessage(issues.length ? issues.join(' ') : 'Notifications et son activés pour cet onglet.');
  }

  function disable() {
    setEnabled({ notification: false, sound: false });
    setMessage('Alertes désactivées.');
  }

  function alertOutage() {
    if (enabled.notification) {
      try {
        new Notification('Coupure détectée', { body: 'La cible 8.8.8.8 ne répond plus au ping.' });
      } catch (error) {
        setMessage(`Notification impossible : ${error.message}`);
      }
    }
    if (enabled.sound && audio.current) {
      const context = audio.current;
      context.resume().then(() => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = 660;
        gain.gain.value = 0.1;
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + 0.3);
      }).catch(error => setMessage(`Son impossible : ${error.message}`));
    }
  }

  useEffect(() => () => {
    if (audio.current) audio.current.close().catch(error => console.error('Fermeture audio impossible :', error));
  }, []);
  return { enabled, message, enable, disable, alertOutage };
}

function useMonitor(onAlert) {
  const [data, setData] = useState(null);
  const [connection, setConnection] = useState('connecting');
  const alertHandler = useRef(onAlert);
  alertHandler.current = onAlert;

  useEffect(() => {
    let socket;
    let timer;
    let stopped = false;
    function connect() {
      setConnection('connecting');
      socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`);
      socket.onopen = () => setConnection('connected');
      socket.onmessage = event => {
        try {
          const message = JSON.parse(event.data);
          if (message.type !== 'init' && message.status === 'offline' && message.outages?.at(-1)?.end === null) {
            alertHandler.current();
          }
          setData(previous => message.type === 'init'
            ? message
            : { ...message, outages: message.outages ?? previous?.outages ?? [] });
        } catch (error) {
          console.error('Données de surveillance invalides :', error);
          setConnection('error');
        }
      };
      socket.onerror = () => setConnection('error');
      socket.onclose = () => {
        if (!stopped) {
          setData(null);
          setConnection('disconnected');
          timer = setTimeout(connect, 3000);
        }
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    };
  }, []);
  return { data, connection };
}

function Layout({ page, connection, children }) {
  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="/"><span className="brand-mark">∿</span><span>pulse<span className="brand-dot">.</span><small>NETWORK MONITOR</small></span></a>
      <div className="side-label">ESPACE DE TRAVAIL</div>
      <nav aria-label="Navigation principale">
        {pages.map(item => <a key={item.href} href={item.href} className={page === item.href ? 'nav-item active' : 'nav-item'} aria-current={page === item.href ? 'page' : undefined}><span className="nav-icon">{item.icon}</span>{item.label}</a>)}
      </nav>
      <div className="sidebar-bottom"><span className="small-dot" /> SURVEILLANCE LOCALE <p>Vos données restent sur cet appareil.</p></div>
    </aside>
    <main className="main">
      <div className="topbar"><span>MONITEUR RÉSEAU <span className="top-separator">/</span> {pages.find(item => item.href === page)?.label.toUpperCase()}</span><span className={`connection ${connection}`}><i />{connection === 'connected' ? 'Serveur connecté' : connection === 'connecting' ? 'Connexion au serveur' : 'Serveur déconnecté'}</span></div>
      {children}
      <footer>Pulse Network Monitor <span>•</span> Surveillance locale en temps réel</footer>
    </main>
  </div>;
}

function Metric({ label, value, unit, hint, accent }) {
  return <div className="metric card"><div className="metric-label">{label}<span className={`metric-icon ${accent}`}>↗</span></div><div className="metric-value">{value}<span>{value === '—' ? '' : unit}</span></div><div className="metric-hint">{hint}</div></div>;
}

function LineChart({ values, statuses, color, max, label }) {
  const valid = values.map((value, i) => statuses[i] === 'online' && Number.isFinite(Number(value)) ? Number(value) : null);
  const ceiling = max || Math.max(10, ...valid.filter(value => value !== null)) * 1.15;
  const segments = [];
  let segment = [];
  valid.forEach((value, i) => {
    if (value === null) {
      if (segment.length) segments.push(segment);
      segment = [];
    } else {
      segment.push(`${(i / Math.max(values.length - 1, 1)) * 1000},${180 - Math.min(value / ceiling, 1) * 160}`);
    }
  });
  if (segment.length) segments.push(segment);
  return <div className="plot">
    <div className="plot-scale"><span>{Math.round(ceiling)}</span><span>{Math.round(ceiling / 2)}</span><span>0</span></div>
    <svg viewBox="0 0 1000 200" preserveAspectRatio="none" role="img" aria-label={label}>
      {[20, 100, 180].map(y => <line key={y} x1="0" x2="1000" y1={y} y2={y} className="grid-line" />)}
      {segments.map((points, i) => points.length === 1 ? <circle key={i} cx={points[0].split(',')[0]} cy={points[0].split(',')[1]} r="4" fill={color} /> : <polyline key={i} points={points.join(' ')} fill="none" stroke={color} strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />)}
    </svg>
    {!values.length && <div className="plot-empty">En attente des premières mesures</div>}
  </div>;
}

function formatDuration(start, end) {
  return formatDurationMs(new Date(end).getTime() - new Date(start).getTime());
}

function formatDurationMs(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  if (seconds < 0 || !Number.isFinite(seconds)) return 'Indisponible';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours ? `${hours} h ` : ''}${minutes ? `${minutes} min ` : ''}${seconds % 60} s`;
}

function OutageHistory({ outages }) {
  return <section className="card outage-card">
    <div className="card-header"><div><h2>Journal des coupures</h2><p>Début détecté et rétablissement à la première réponse reçue.</p></div><span className="badge">{outages ? `${outages.length} ENREGISTRÉES` : 'EN ATTENTE'}</span></div>
    {!outages ? <p className="outage-empty">En attente du serveur.</p> : outages.length === 0 ? <p className="outage-empty">Aucune coupure enregistrée.</p> : <div className="outage-table-wrap">
      <table className="outage-table"><thead><tr><th>Début détecté</th><th>Rétablissement détecté</th><th>Durée observée</th><th>Statut</th></tr></thead>
        <tbody>{[...outages].reverse().map(outage => <tr key={outage.id}>
          <td>{new Date(outage.start).toLocaleString('fr-FR')}</td>
          <td>{outage.end ? new Date(outage.end).toLocaleString('fr-FR') : 'En attente'}</td>
          <td>{outage.end ? formatDuration(outage.start, outage.end) : 'En cours'}</td>
          <td><span className={outage.end ? 'outage-state restored' : 'outage-state ongoing'}>{outage.end ? 'Rétablie' : 'En cours'}</span></td>
        </tr>)}</tbody>
      </table>
    </div>}
    <p className="outage-note">Les horaires correspondent aux détections, pas nécessairement aux instants exacts. Si le moniteur est arrêté pendant une coupure, la durée inclut la période sans surveillance.</p>
  </section>;
}

function Dashboard({ data, connection, alerts }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const history = data?.history || emptyHistory;
  const count = history.status.length;
  const status = history.status.at(-1);
  const online = history.status.filter(item => item === 'online').length;
  const uptime = count ? Math.round(online / count * 100) : null;
  const lastLatency = history.latencies.at(-1);
  const lastLoss = history.packetLoss.at(-1);
  const live = connection === 'connected' && !!data;
  const latency = live && status === 'online' ? Number(lastLatency) : null;
  const stats = data?.stats;
  const outages = data?.outages;
  const currentOutage = outages?.at(-1)?.end === null ? outages.at(-1) : null;
  const longestOutage = outages ? longestCompletedOutage(outages) : null;
  const averageOutage = outages ? averageCompletedOutage(outages) : null;
  const perDay = outages ? dailyOutages(outages) : [];
  const today = new Date(now).toLocaleDateString('fr-FR');
  const todayCount = perDay.find(day => day.label === today)?.count || 0;
  const jitter = calculateJitter(history);
  const lastSuccess = data?.lastSuccessAt ? new Date(data.lastSuccessAt) : null;
  const availability = data?.availability;
  const targets = data?.targets || [];
  const knownTargets = targets.filter(target => target.status !== 'pending');
  const targetSummary = !knownTargets.length ? 'En attente des mesures.' :
    knownTargets.every(target => target.status === 'online') ? 'Toutes les cibles répondent.' :
    knownTargets.every(target => target.status === 'offline') ? 'Aucune cible ne répond. Le réseau ou les requêtes ICMP peuvent être bloqués.' :
    'Certaines cibles répondent : les autres peuvent être inaccessibles ou bloquer le ping.';
  return <>
    <div className="page-heading"><div><div className="eyebrow"><span /> MONITORING EN DIRECT</div><h1>Vue d’ensemble<span>.</span></h1><p>Votre connexion, en un coup d’œil.</p></div><div className="target"><span className="target-icon">◎</span><div><small>CIBLE DE SURVEILLANCE</small><strong>8.8.8.8 <em>Google DNS</em></strong></div></div></div>
    {!live && <div className="notice" role="status">Connexion au serveur indisponible ou en cours. Les dernières mesures peuvent être obsolètes.</div>}
    <div className="status-strip card"><div className={`status-orb ${live && status === 'online' ? 'good' : live && status === 'offline' ? 'bad' : ''}`}>◉</div><div><div className="strip-title">{!live || !status ? 'En attente de mesures' : status === 'online' ? 'Connexion opérationnelle' : 'Cible inaccessible'}</div><div className="strip-sub">Sonde ICMP vers 8.8.8.8 · Actualisation environ chaque seconde</div></div><div className="strip-right"><span className="live-tag"><i /> {live && status ? 'EN DIRECT' : 'EN ATTENTE'}</span><small>Dernière mesure {history.timestamps.at(-1) || '—'}</small></div></div>
    <section className="card outage-card monitor-options"><div className="card-header"><div><h2>Cibles surveillées</h2><p>{targetSummary}</p></div></div><div className="targets-list">{targets.map(target => <div key={target.host} className="target-result"><span className={`target-status ${target.status}`} /><strong>{target.host}</strong><span>{target.status === 'online' ? `Répond · ${target.latency} ms` : target.status === 'offline' ? 'Sans réponse' : 'En attente'}</span></div>)}</div><p className="outage-note">Ces tests ne permettent pas de déterminer à eux seuls la cause d’une coupure.</p></section>
    <section className="card outage-card monitor-options"><div className="card-header"><div><h2>Alertes de coupure</h2><p>Notification et son lors d’une nouvelle coupure de 8.8.8.8. Gardez cet onglet ouvert.</p></div>{alerts.enabled.notification || alerts.enabled.sound ? <button className="button-secondary" onClick={alerts.disable}>Désactiver</button> : <button className="button-secondary" onClick={alerts.enable}>Activer les alertes</button>}</div>{alerts.message && <p className="outage-note" role="status">{alerts.message}</p>}</section>
    <div className="metrics">
      <Metric label="LATENCE ACTUELLE" value={latency === null || !Number.isFinite(latency) ? '—' : latency} unit=" ms" hint="Temps de réponse" accent="purple" />
      <Metric label="PERTE DE PAQUETS" value={live && count ? lastLoss : '—'} unit=" %" hint="Dernière mesure" accent="orange" />
      <Metric label="DISPONIBILITÉ" value={uptime === null ? '—' : uptime} unit=" %" hint="Sur l’historique affiché" accent="green" />
      <Metric label="COUPURES" value={data ? data.outageCount : '—'} unit="" hint="Depuis le démarrage" accent="red" />
    </div>
    <div className="analysis-grid">
      <Metric label="COUPURE EN COURS" value={currentOutage ? formatDuration(currentOutage.start, Date.now()) : '—'} unit="" hint={!live ? 'En attente du serveur' : currentOutage ? 'Depuis la détection' : 'Aucune coupure en cours'} accent="red" />
      <Metric label="COUPURES AUJOURD’HUI" value={outages ? todayCount : '—'} unit="" hint="Selon la date locale" accent="orange" />
      <Metric label="PLUS LONGUE COUPURE" value={longestOutage ? formatDuration(longestOutage.start, longestOutage.end) : '—'} unit="" hint="Parmi les coupures terminées" accent="red" />
      <Metric label="JITTER" value={jitter === null ? '—' : jitter} unit=" ms" hint="Paires réussies parmi les 10 dernières mesures" accent="purple" />
      <Metric label="DERNIÈRE RÉPONSE" value={lastSuccess ? lastSuccess.toLocaleTimeString('fr-FR') : '—'} unit="" hint={!live ? 'En attente du serveur' : lastSuccess ? `${lastSuccess.toLocaleDateString('fr-FR')} · session actuelle` : 'Aucune réponse cette session'} accent="green" />
    </div>
    <div className="analysis-grid">
      <Metric label="DISPONIBILITÉ 24 H" value={availability?.day.percent ?? '—'} unit=" %" hint={availability ? `${availability.day.total} mesures effectuées` : 'En attente du serveur'} accent="green" />
      <Metric label="DISPONIBILITÉ 7 JOURS" value={availability?.week.percent ?? '—'} unit=" %" hint={availability ? `${availability.week.total} mesures effectuées` : 'En attente du serveur'} accent="green" />
      <Metric label="DURÉE MOYENNE" value={averageOutage === null ? '—' : formatDurationMs(averageOutage)} unit="" hint="Coupures terminées uniquement" accent="orange" />
    </div>
    <p className="availability-note">Les disponibilités concernent 8.8.8.8 et les mesures réellement effectuées. Elles ne couvrent que les données collectées depuis l’activation de cette fonction.</p>
    <div className="charts">
      <section className="card chart-card wide"><div className="card-header"><div><h2>Latence</h2><p>Temps de réponse de la cible</p></div><span className="badge">DERNIÈRES MESURES</span></div><LineChart values={history.latencies} statuses={history.status} color="#a98aff" label="Graphique de latence en millisecondes" /><div className="chart-bottom"><span>{history.timestamps[0] || '—'}</span><span>{history.timestamps.at(-1) || '—'}</span></div><div className="stats-row"><div>MINIMUM <strong>{count && stats ? `${stats.min} ms` : '—'}</strong></div><div>MOYENNE <strong>{count && stats ? `${stats.avg} ms` : '—'}</strong></div><div>MAXIMUM <strong>{count && stats ? `${stats.max} ms` : '—'}</strong></div></div></section>
      <section className="card chart-card"><div className="card-header"><div><h2>Disponibilité</h2><p>Sur les {count} dernières mesures</p></div><span className="badge">HISTORIQUE</span></div><div className="donut-wrap"><div className="donut" style={{ background: `conic-gradient(#67e4b7 ${(uptime || 0) * 3.6}deg, #293140 0)` }}><div><strong>{uptime === null ? '—' : `${uptime}%`}</strong><span>DISPONIBLE</span></div></div></div><div className="legend"><span><i className="green-dot" /> En ligne <b>{online}</b></span><span><i className="red-dot" /> Hors ligne <b>{count - online}</b></span></div></section>
      <section className="card chart-card"><div className="card-header"><div><h2>Perte de paquets</h2><p>Évolution de la perte en %</p></div><span className="badge">ICMP</span></div><LineChart values={history.packetLoss} statuses={history.status.map(() => 'online')} color="#ffc77c" max={100} label="Graphique de perte de paquets en pourcentage" /><div className="chart-bottom"><span>{history.timestamps[0] || '—'}</span><span>{history.timestamps.at(-1) || '—'}</span></div></section>
      <section className="card chart-card"><div className="card-header"><div><h2>Historique des statuts</h2><p>Chaque barre représente une mesure</p></div><span className="badge">120 MAX.</span></div><div className="timeline" aria-label={`Historique : ${online} mesures en ligne et ${count - online} hors ligne`}>{count ? history.status.map((item, index) => <span key={index} className={item} title={`${history.timestamps[index]} : ${item === 'online' ? 'en ligne' : 'hors ligne'}`} />) : <p>Aucune mesure pour le moment.</p>}</div><div className="chart-bottom"><span>Plus ancien</span><span>Plus récent</span></div><div className="legend horizontal"><span><i className="green-dot" /> En ligne</span><span><i className="red-dot" /> Hors ligne</span></div></section>
    </div>
    <OutageHistory outages={data?.outages} />
    <section className="card outage-card"><div className="card-header"><div><h2>Coupures par jour</h2><p>Nombre de coupures commencées chaque jour, selon la date locale.</p></div></div>
      {!outages ? <p className="outage-empty">En attente du serveur.</p> : perDay.length === 0 ? <p className="outage-empty">Aucune coupure enregistrée.</p> : <div className="outage-table-wrap"><table className="outage-table"><thead><tr><th>Date</th><th>Coupures</th></tr></thead><tbody>{perDay.map(day => <tr key={day.label}><td>{day.label}</td><td>{day.count}</td></tr>)}</tbody></table></div>}
    </section>
  </>;
}

function ExportPage({ data, connection }) {
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState('');
  const history = data?.history || emptyHistory;
  const rows = history.timestamps.map((timestamp, i) => ({ heure: timestamp, latence_ms: history.latencies[i], perte_pct: history.packetLoss[i], statut: history.status[i] }));
  const csvCell = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
  function download(content, mime, filename) {
    const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
    const link = document.createElement('a');
    link.href = url; link.download = filename;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportOutages(format) {
    if (!data?.outages?.length || connection !== 'connected') return;
    const outages = data.outages.map(outage => ({
      debut: outage.start,
      retablissement: outage.end,
      duree_secondes: outage.end && Date.parse(outage.end) >= Date.parse(outage.start)
        ? (Date.parse(outage.end) - Date.parse(outage.start)) / 1000 : null,
      statut: outage.end ? 'retablie' : 'en cours'
    }));
    const content = format === 'json'
      ? JSON.stringify({ date_export: new Date().toISOString(), cible: '8.8.8.8', coupures: outages }, null, 2)
      : ['debut,retablissement,duree_secondes,statut', ...outages.map(outage => Object.values(outage).map(csvCell).join(','))].join('\r\n');
    download(content, format === 'json' ? 'application/json' : 'text/csv', `coupures-${Date.now()}.${format}`);
    setMessage(`Journal des coupures ${format.toUpperCase()} préparé.`);
  }
  function exportFile(format) {
    if (!rows.length || connection !== 'connected') return;
    const snapshot = { date_export: new Date().toISOString(), cible: '8.8.8.8', coupures: data.outageCount, statistiques: data.stats, mesures: rows };
    const escapeHtml = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    let content;
    let mime;
    if (format === 'json') {
      content = JSON.stringify(snapshot, null, 2); mime = 'application/json';
    } else if (format === 'csv') {
      content = ['heure,latence_ms,perte_pct,statut', ...rows.map(row => Object.values(row).map(csvCell).join(','))].join('\r\n'); mime = 'text/csv';
    } else if (format === 'html') {
      content = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Rapport réseau</title><h1>Rapport réseau</h1><p>Export : ${escapeHtml(snapshot.date_export)} · Cible : 8.8.8.8</p><table border="1"><tr><th>Heure</th><th>Latence (ms)</th><th>Perte (%)</th><th>Statut</th></tr>${rows.map(row => `<tr>${Object.values(row).map(value => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('')}</table></html>`; mime = 'text/html';
    } else {
      content = `Rapport réseau — ${snapshot.date_export}\nCible : 8.8.8.8\nCoupures : ${snapshot.coupures}\n\nHeure | Latence (ms) | Perte (%) | Statut\n${rows.map(row => Object.values(row).join(' | ')).join('\n')}`; mime = 'text/plain';
    }
    download(content, mime, `monitoring-${Date.now()}.${format}`);
    setMessage(`Export ${format.toUpperCase()} préparé.`);
  }
  return <><div className="page-heading"><div><div className="eyebrow"><span /> VOS DONNÉES</div><h1>Exporter<span>.</span></h1><p>Gardez une trace de vos dernières mesures.</p></div></div>
    <section className="card content-card"><div className="card-header"><div><h2>Exporter les données</h2><p>Choisissez le format qui vous convient.</p></div><span className="badge">{rows.length} MESURES</span></div><div className="export-grid">{[['json', 'JSON', 'Données structurées'], ['csv', 'CSV', 'Pour vos tableurs'], ['html', 'HTML', 'Rapport consultable'], ['txt', 'Texte', 'Rapport simple']].map(([format, title, description]) => <button key={format} className="export-option" disabled={!rows.length || connection !== 'connected'} onClick={() => exportFile(format)}><span className="export-icon">↗</span><strong>{title}</strong><small>{description}</small><span className="export-action">Télécharger →</span></button>)}</div><p className="info-text">L’export contient les {rows.length} mesures présentes en mémoire sur le serveur (120 maximum). Elles sont perdues au redémarrage.</p>{message && <p className="success-text" role="status">{message}</p>}</section>
    <section className="card content-card"><div className="card-header"><div><h2>Exporter le journal des coupures</h2><p>Début, rétablissement, durée et statut de chaque coupure de 8.8.8.8.</p></div><span className="badge">{data?.outages?.length ?? 0} COUPURES</span></div><div className="journal-export"><button className="button-secondary" disabled={!data?.outages?.length || connection !== 'connected'} onClick={() => exportOutages('json')}>Télécharger le journal JSON</button><button className="button-secondary" disabled={!data?.outages?.length || connection !== 'connected'} onClick={() => exportOutages('csv')}>Télécharger le journal CSV</button></div></section>
    <section className="card content-card"><div className="card-header"><div><h2>Aperçu des mesures</h2><p>Vérifiez les données avant de les télécharger.</p></div><button className="button-secondary" onClick={() => setPreview(!preview)}>{preview ? 'Masquer' : 'Afficher l’aperçu'}</button></div>{preview && <pre className="preview">{rows.length ? JSON.stringify(rows, null, 2) : 'Aucune mesure disponible.'}</pre>}</section>
  </>;
}

function GuidePage() {
  return <><div className="page-heading"><div><div className="eyebrow"><span /> BIEN DÉMARRER</div><h1>Guide<span>.</span></h1><p>Comprendre les mesures et utiliser Pulse.</p></div></div>
    <div className="guide-grid">
      <section className="card content-card"><div className="section-number">01 / À PROPOS</div><h2>Une vue claire de votre réseau.</h2><p>Pulse envoie des sondes ICMP à 8.8.8.8, 1.1.1.1 et 9.9.9.9. Une cible inaccessible ne signifie pas nécessairement que toute votre connexion Internet est coupée.</p><a className="button-primary" href="/">Ouvrir le moniteur →</a></section>
      <section className="card content-card"><div className="section-number">02 / LES INDICATEURS</div><h2>Comment lire les données ?</h2><div className="guide-list"><div><strong>Latence et perte</strong><p>La latence est le temps aller-retour. Une perte répétée peut indiquer une instabilité.</p></div><div><strong>Disponibilité et coupures</strong><p>Les indicateurs sur 24 h et 7 jours ne comptent que les mesures réellement effectuées vers 8.8.8.8. Le journal conserve les coupures après redémarrage. Le rétablissement est enregistré à la première réponse.</p></div><div><strong>Alertes</strong><p>Activez les alertes sur le tableau de bord et autorisez les notifications. Le son et les notifications nécessitent que cet onglet reste ouvert ; réactivez-les après rechargement ou changement de page.</p></div></div></section>
      <section className="card content-card"><div className="section-number">03 / DÉMARRAGE</div><h2>Lancer le projet</h2><p>Installez les dépendances puis démarrez le serveur Node.js. L’interface React est construite automatiquement.</p><pre className="code">npm install{'\n'}npm start</pre><p>Ouvrez ensuite <strong>http://localhost:3000</strong>. Arrêtez le serveur avec Ctrl+C.</p></section>
      <section className="card content-card"><div className="section-number">04 / DÉPANNAGE</div><h2>Besoin d’aide ?</h2><div className="guide-list"><div><strong>Serveur inaccessible</strong><p>Vérifiez que le serveur fonctionne et que le port 3000 est libre. Vous pouvez définir la variable PORT avant le lancement.</p></div><div><strong>Aucune réponse au ping</strong><p>Vérifiez votre réseau et votre pare-feu. Certaines configurations bloquent les requêtes ICMP vers la cible.</p></div><div><strong>Données absentes</strong><p>Attendez la première mesure. Les statistiques sur 24 h et 7 jours commencent à se remplir à partir de leur activation.</p></div></div></section>
    </div>
  </>;
}

function App() {
  const page = pages.some(item => item.href === location.pathname) ? location.pathname : '/';
  const alerts = useAlerts();
  const monitor = useMonitor(alerts.alertOutage);
  return <Layout page={page} connection={monitor.connection}>{page === '/export.html' ? <ExportPage {...monitor} /> : page === '/guide.html' ? <GuidePage /> : <Dashboard {...monitor} alerts={alerts} />}</Layout>;
}

createRoot(document.getElementById('root')).render(<App />);
