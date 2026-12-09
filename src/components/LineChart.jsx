import React from 'react';

export function LineChart({ history }) {
  const numberOrNull = (value) =>
    value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
  const latencies = history.latencies.map((value, i) => (history.status[i] === 'online' ? numberOrNull(value) : null));
  const losses = history.packetLoss.map(numberOrNull);
  const ceiling = Math.ceil(Math.max(10, ...latencies.filter((value) => value !== null)) * 1.15);

  function series(values, max, color, dashed, label) {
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
              strokeDasharray={dashed ? '8 5' : undefined}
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
      <div className="chart-legend">
        <span>
          <i className="latency-line" /> Latence (ms, axe gauche)
        </span>
        <span>
          <i className="loss-line" /> Perte (%, axe droit)
        </span>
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
          aria-label="Latence en millisecondes et perte de paquets en pourcentage"
        >
          {[20, 100, 180].map((y) => (
            <line key={y} x1="0" x2="1000" y1={y} y2={y} className="grid-line" />
          ))}
          {series(latencies, ceiling, '#a98aff', false, 'Latence')}
          {series(losses, 100, '#ffc77c', true, 'Perte de paquets')}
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
