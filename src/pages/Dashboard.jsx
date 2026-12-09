import React, { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { LineChart } from '../components/LineChart';
import { averageCompletedOutage, calculateJitter, dailyOutages, longestCompletedOutage } from '../metrics.mjs';
import { emptyHistory } from '../shared';

function Metric({ label, value, unit, hint, accent }) {
  return (
    <div className="metric card">
      <div className="metric-label">
        {label}
        <span className={`metric-icon ${accent}`}>↗</span>
      </div>
      <div className="metric-value">
        {value}
        <span>{value === '—' ? '' : unit}</span>
      </div>
      <div className="metric-hint">{hint}</div>
    </div>
  );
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
  return (
    <section className="card outage-card">
      <div className="card-header">
        <div>
          <h2>Journal des coupures</h2>
          <p>Début détecté et rétablissement à la première réponse reçue.</p>
        </div>
        <span className="badge">{outages ? `${outages.length} ENREGISTRÉES` : 'EN ATTENTE'}</span>
      </div>
      {!outages ? (
        <p className="outage-empty">En attente du serveur.</p>
      ) : outages.length === 0 ? (
        <p className="outage-empty">Aucune coupure enregistrée.</p>
      ) : (
        <div className="outage-table-wrap">
          <table className="outage-table">
            <thead>
              <tr>
                <th>Début détecté</th>
                <th>Rétablissement détecté</th>
                <th>Durée observée</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {[...outages].reverse().map((outage) => (
                <tr key={outage.id}>
                  <td>{new Date(outage.start).toLocaleString('fr-FR')}</td>
                  <td>{outage.end ? new Date(outage.end).toLocaleString('fr-FR') : 'En attente'}</td>
                  <td>{outage.end ? formatDuration(outage.start, outage.end) : 'En cours'}</td>
                  <td>
                    <span className={outage.end ? 'outage-state restored' : 'outage-state ongoing'}>
                      {outage.end ? 'Rétablie' : 'En cours'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="outage-note">
        Les horaires correspondent aux détections, pas nécessairement aux instants exacts. Si le moniteur est arrêté
        pendant une coupure, la durée inclut la période sans surveillance.
      </p>
    </section>
  );
}

export function Dashboard({ data, connection, alerts }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const history = data?.history || emptyHistory;
  const count = history.status.length;
  const status = history.status.at(-1);
  const online = history.status.filter((item) => item === 'online').length;
  const uptime = count ? Math.round((online / count) * 100) : null;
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
  const todayCount = perDay.find((day) => day.label === today)?.count || 0;
  const jitter = calculateJitter(history);
  const lastSuccess = data?.lastSuccessAt ? new Date(data.lastSuccessAt) : null;
  const availability = data?.availability;
  const targets = data?.targets || [];
  const alertsEnabled = alerts.enabled.notification || alerts.enabled.sound;
  const knownTargets = targets.filter((target) => target.status !== 'pending');
  const targetSummary = !knownTargets.length
    ? 'En attente des mesures.'
    : knownTargets.every((target) => target.status === 'online')
      ? 'Toutes les cibles répondent.'
      : knownTargets.every((target) => target.status === 'offline')
        ? 'Aucune cible ne répond. Le réseau ou les requêtes ICMP peuvent être bloqués.'
        : 'Certaines cibles répondent : les autres peuvent être inaccessibles ou bloquer le ping.';
  return (
    <>
      <h1 className="visually-hidden">Tableau de bord réseau</h1>
      <div className="dashboard-heading">
        <div className="heading-actions">
          <div className="target status-card" title="Sonde ICMP vers 8.8.8.8 · Actualisation environ chaque seconde">
            <span
              className={`status-indicator ${live && status === 'online' ? 'good' : live && status === 'offline' ? 'bad' : ''}`}
              aria-hidden="true"
            >
              ◉
            </span>
            <div>
              <small>STATUT DE LA CIBLE</small>
              <strong>
                {!live || !status
                  ? 'En attente de mesures'
                  : status === 'online'
                    ? 'Connexion opérationnelle'
                    : 'Cible inaccessible'}
              </strong>
              <span className="status-detail">Dernière mesure {history.timestamps.at(-1) || '—'}</span>
              <span className="visually-hidden">Sonde ICMP vers 8.8.8.8, actualisation environ chaque seconde.</span>
            </div>
          </div>
          <div className="target">
            <span className="target-icon">◎</span>
            <div>
              <small>CIBLE DE SURVEILLANCE</small>
              <strong>
                8.8.8.8 <em>Google DNS</em>
              </strong>
            </div>
          </div>
          <section
            className="target monitored-card"
            aria-labelledby="targets-heading"
            title={`${targetSummary} Ces tests ne permettent pas de déterminer à eux seuls la cause d’une coupure.`}
          >
            <div>
              <h2 id="targets-heading" className="monitored-title">
                Cibles surveillées
              </h2>
              {targets.length ? (
                <ul className="targets-list">
                  {targets.map((target) => (
                    <li key={target.host} className="target-result">
                      <span className={`target-status ${target.status}`} aria-hidden="true" />
                      <strong>{target.host}</strong>
                      <span>
                        {target.status === 'online'
                          ? `Répond · ${target.latency} ms`
                          : target.status === 'offline'
                            ? 'Sans réponse'
                            : 'En attente'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="target-placeholder">En attente des mesures.</span>
              )}
              <span className="visually-hidden">
                {targetSummary} Ces tests ne permettent pas de déterminer à eux seuls la cause d’une coupure.
              </span>
            </div>
          </section>
          <button
            type="button"
            className={`target action-control alert-toggle ${alertsEnabled ? 'active' : ''}`}
            aria-label="Alertes de coupure"
            aria-pressed={alertsEnabled}
            aria-busy={alerts.pending}
            disabled={alerts.pending}
            onClick={alertsEnabled ? alerts.disable : alerts.enable}
            title={
              alerts.pending
                ? 'Activation des alertes'
                : alertsEnabled
                  ? 'Désactiver les alertes'
                  : 'Activer les alertes'
            }
          >
            <svg
              className="alert-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
              <path d="M10 21h4" />
              {!alertsEnabled && <path d="M3 3l18 18" />}
            </svg>
            <span className="action-label">Alertes</span>
          </button>
          <Link
            className="target action-control"
            href="/export"
            aria-label="Exporter les données"
            title="Exporter les données"
          >
            <svg
              className="target-icon action-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3v12m-4-4 4 4 4-4" />
              <path d="M4 17v3h16v-3" />
            </svg>
            <span className="action-label">Exporter</span>
          </Link>
        </div>
      </div>
      {alerts.message && (
        <p className="alert-message" role="status">
          {alerts.message}
        </p>
      )}
      {!live && (
        <div className="notice" role="status">
          Connexion au serveur indisponible ou en cours. Les dernières mesures peuvent être obsolètes.
        </div>
      )}
      <div className="metrics">
        <Metric
          label="LATENCE ACTUELLE"
          value={latency === null || !Number.isFinite(latency) ? '—' : latency}
          unit=" ms"
          hint="Temps de réponse"
          accent="purple"
        />
        <Metric
          label="PERTE DE PAQUETS"
          value={live && count ? lastLoss : '—'}
          unit=" %"
          hint="Dernière mesure"
          accent="orange"
        />
        <Metric
          label="DISPONIBILITÉ"
          value={uptime === null ? '—' : uptime}
          unit=" %"
          hint="Sur l’historique affiché"
          accent="green"
        />
        <Metric
          label="COUPURES"
          value={data ? data.outageCount : '—'}
          unit=""
          hint="Depuis le démarrage"
          accent="red"
        />
        <Metric
          label="COUPURE EN COURS"
          value={currentOutage ? formatDuration(currentOutage.start, now) : '—'}
          unit=""
          hint={!live ? 'En attente du serveur' : currentOutage ? 'Depuis la détection' : 'Aucune coupure en cours'}
          accent="red"
        />
        <Metric
          label="COUPURES AUJOURD’HUI"
          value={outages ? todayCount : '—'}
          unit=""
          hint="Selon la date locale"
          accent="orange"
        />
        <Metric
          label="PLUS LONGUE COUPURE"
          value={longestOutage ? formatDuration(longestOutage.start, longestOutage.end) : '—'}
          unit=""
          hint="Parmi les coupures terminées"
          accent="red"
        />
        <Metric
          label="JITTER"
          value={jitter === null ? '—' : jitter}
          unit=" ms"
          hint="Paires réussies parmi les 10 dernières mesures"
          accent="purple"
        />
        <Metric
          label="DERNIÈRE RÉPONSE"
          value={lastSuccess ? lastSuccess.toLocaleTimeString('fr-FR') : '—'}
          unit=""
          hint={
            !live
              ? 'En attente du serveur'
              : lastSuccess
                ? `${lastSuccess.toLocaleDateString('fr-FR')} · session actuelle`
                : 'Aucune réponse cette session'
          }
          accent="green"
        />
        <Metric
          label="DISPONIBILITÉ 24 H"
          value={availability?.day.percent ?? '—'}
          unit=" %"
          hint={availability ? `${availability.day.total} mesures effectuées` : 'En attente du serveur'}
          accent="green"
        />
        <Metric
          label="DISPONIBILITÉ 7 JOURS"
          value={availability?.week.percent ?? '—'}
          unit=" %"
          hint={availability ? `${availability.week.total} mesures effectuées` : 'En attente du serveur'}
          accent="green"
        />
        <Metric
          label="DURÉE MOYENNE"
          value={averageOutage === null ? '—' : formatDurationMs(averageOutage)}
          unit=""
          hint="Coupures terminées uniquement"
          accent="orange"
        />
      </div>
      <p className="availability-note">
        Les disponibilités concernent 8.8.8.8 et les mesures réellement effectuées. Elles ne couvrent que les données
        collectées depuis l’activation de cette fonction.
      </p>
      <div className="charts">
        <section className="card chart-card wide">
          <div className="card-header">
            <div>
              <h2>Latence, perte et jitter</h2>
              <p>Jitter calculé sur les 10 dernières mesures de la cible</p>
            </div>
            <span className="badge">DERNIÈRES MESURES</span>
          </div>
          <LineChart history={history} />
          <div className="chart-bottom">
            <span>{history.timestamps[0] || '—'}</span>
            <span>{history.timestamps.at(-1) || '—'}</span>
          </div>
          <div className="stats-row">
            <div>
              MINIMUM <strong>{count && stats ? `${stats.min} ms` : '—'}</strong>
            </div>
            <div>
              MOYENNE <strong>{count && stats ? `${stats.avg} ms` : '—'}</strong>
            </div>
            <div>
              MAXIMUM <strong>{count && stats ? `${stats.max} ms` : '—'}</strong>
            </div>
          </div>
        </section>
        <section className="card chart-card">
          <div className="card-header">
            <div>
              <h2>Disponibilité</h2>
              <p>Sur les {count} dernières mesures</p>
            </div>
            <span className="badge">HISTORIQUE</span>
          </div>
          <div className="donut-wrap">
            <div
              className="donut"
              style={{ background: `conic-gradient(#67e4b7 ${(uptime || 0) * 3.6}deg, #293140 0)` }}
            >
              <div>
                <strong>{uptime === null ? '—' : `${uptime}%`}</strong>
                <span>DISPONIBLE</span>
              </div>
            </div>
          </div>
          <div className="legend">
            <span>
              <i className="green-dot" /> En ligne <b>{online}</b>
            </span>
            <span>
              <i className="red-dot" /> Hors ligne <b>{count - online}</b>
            </span>
          </div>
        </section>
        <section className="card chart-card">
          <div className="card-header">
            <div>
              <h2>Historique des statuts</h2>
              <p>Chaque barre représente une mesure</p>
            </div>
            <span className="badge">120 MAX.</span>
          </div>
          <div
            className="timeline"
            aria-label={`Historique : ${online} mesures en ligne et ${count - online} hors ligne`}
          >
            {count ? (
              history.status.map((item, index) => (
                <span
                  key={index}
                  className={item}
                  title={`${history.timestamps[index]} : ${item === 'online' ? 'en ligne' : 'hors ligne'}`}
                />
              ))
            ) : (
              <p>Aucune mesure pour le moment.</p>
            )}
          </div>
          <div className="chart-bottom">
            <span>Plus ancien</span>
            <span>Plus récent</span>
          </div>
          <div className="legend horizontal">
            <span>
              <i className="green-dot" /> En ligne
            </span>
            <span>
              <i className="red-dot" /> Hors ligne
            </span>
          </div>
        </section>
      </div>
      <OutageHistory outages={data?.outages} />
      <section className="card outage-card">
        <div className="card-header">
          <div>
            <h2>Coupures par jour</h2>
            <p>Nombre de coupures commencées chaque jour, selon la date locale.</p>
          </div>
        </div>
        {!outages ? (
          <p className="outage-empty">En attente du serveur.</p>
        ) : perDay.length === 0 ? (
          <p className="outage-empty">Aucune coupure enregistrée.</p>
        ) : (
          <div className="outage-table-wrap">
            <table className="outage-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Coupures</th>
                </tr>
              </thead>
              <tbody>
                {perDay.map((day) => (
                  <tr key={day.label}>
                    <td>{day.label}</td>
                    <td>{day.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
