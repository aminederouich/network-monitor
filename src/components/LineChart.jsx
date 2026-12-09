import React, { useState } from 'react';
import { calculateJitterSeries } from '../metrics.mjs';

export function LineChart({ history }) {
  const [visible, setVisible] = useState({ latency: true, loss: true, jitter: true });
  const numberOrNull = (value) =>
    value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
  const latencies = history.latencies.map((value, i) => (history.status[i] === 'online' ? numberOrNull(value) : null));
  const losses = history.packetLoss.map(numberOrNull);
  const jitter = calculateJitterSeries(history);
  const millisecondValues = [...(visible.latency ? latencies : []), ...(visible.jitter ? jitter : [])];
  const ceiling = Math.ceil(Math.max(10, ...millisecondValues.filter((value) => value !== null)) * 1.15);

  function series(values, max, color, dash, label) {
    const segments = [];
    let segment = [];
    values.forEach((value, i) => {
      if (value === null) {
        if (segment.length) segments.push(segment);
        segment = [];
      } else {
        segment.push(
          `${(i / Math.max(history.timestamps.length - 1, 1)) * 1000},${180 - Math.min(Math.max(value / max, 0), 1) * 160}`,
        );
      }
    });
    if (segment.length) segments.push(segment);
    return (
      <g aria-label={label}>
        {segments.map((points, i) =>
          points.length === 1 ? (
            <circle key={i} cx={points[0].split(',')[0]} cy={points[0].split(',')[1]} r="4" fill={color} />
          ) : (
            <polyline
              key={i}
              points={points.join(' ')}
              fill="none"
              stroke={color}
              strokeWidth="3"
              strokeDasharray={dash}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ),
        )}
      </g>
    );
  }

  return (
    <>
      <div className="chart-legend" role="group" aria-label="Courbes affichées">
        <label>
          <input
            type="checkbox"
            checked={visible.latency}
            onChange={() => setVisible((previous) => ({ ...previous, latency: !previous.latency }))}
          />
          <i className="latency-line" aria-hidden="true" /> Latence (ms, axe gauche)
        </label>
        <label>
          <input
            type="checkbox"
            checked={visible.loss}
            onChange={() => setVisible((previous) => ({ ...previous, loss: !previous.loss }))}
          />
          <i className="loss-line" aria-hidden="true" /> Perte (%, axe droit)
        </label>
        <label>
          <input
            type="checkbox"
            checked={visible.jitter}
            onChange={() => setVisible((previous) => ({ ...previous, jitter: !previous.jitter }))}
          />
          <i className="jitter-line" aria-hidden="true" /> Jitter (ms, axe gauche)
        </label>
      </div>
      <div className="plot">
        <div className="plot-scale" aria-hidden="true">
          <span>{ceiling}</span>
          <span>{ceiling / 2}</span>
          <span>0</span>
        </div>
        <svg
          viewBox="0 0 1000 200"
          preserveAspectRatio="none"
          role="img"
          aria-label="Latence et jitter en millisecondes et perte de paquets en pourcentage"
        >
          {[20, 100, 180].map((y) => (
            <line key={y} x1="0" x2="1000" y1={y} y2={y} className="grid-line" />
          ))}
          {visible.latency && series(latencies, ceiling, '#a98aff', undefined, 'Latence')}
          {visible.loss && series(losses, 100, '#ffc77c', '8 5', 'Perte de paquets')}
          {visible.jitter && series(jitter, ceiling, '#67e4b7', '2 6', 'Jitter')}
        </svg>
        <div className="plot-scale plot-scale-right" aria-hidden="true">
          <span>100</span>
          <span>50</span>
          <span>0</span>
        </div>
        {!history.timestamps.length && <div className="plot-empty">En attente des premières mesures</div>}
      </div>
    </>
  );
}
