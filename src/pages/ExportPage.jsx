import React, { useState } from 'react';
import { emptyHistory } from '../shared';

export function ExportPage({ data, connection }) {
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
