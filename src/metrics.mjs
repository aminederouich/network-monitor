export function calculateJitter(history) {
  const start = Math.max(0, history.status.length - 10);
  if (history.status.at(-1) !== 'online') return null;
  const differences = [];
  for (let i = start + 1; i < history.status.length; i++) {
    const previous = history.latencies[i - 1];
    const current = history.latencies[i];
    if (history.status[i - 1] === 'online' && history.status[i] === 'online' &&
        previous !== null && previous !== '' && current !== null && current !== '' &&
        Number.isFinite(Number(previous)) && Number.isFinite(Number(current))) {
      differences.push(Math.abs(Number(current) - Number(previous)));
    }
  }
  return differences.length ? Math.round(differences.reduce((sum, value) => sum + value, 0) / differences.length * 10) / 10 : null;
}

export function calculateJitterSeries(history) {
  return history.status.map((_, index) => {
    const start = Math.max(0, index - 9);
    return calculateJitter({
      status: history.status.slice(start, index + 1),
      latencies: history.latencies.slice(start, index + 1)
    });
  });
}

export function dailyOutages(outages) {
  const counts = new Map();
  for (const outage of outages) {
    const date = new Date(outage.start);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const previous = counts.get(key);
    counts.set(key, { label: date.toLocaleDateString('fr-FR'), count: (previous?.count || 0) + 1 });
  }
  return [...counts.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([, value]) => value);
}

export function longestCompletedOutage(outages) {
  let longest = null;
  for (const outage of outages) {
    if (!outage.end) continue;
    const duration = Date.parse(outage.end) - Date.parse(outage.start);
    if (Number.isFinite(duration) && duration >= 0 && (!longest || duration > longest.duration)) {
      longest = { ...outage, duration };
    }

  }
  return longest;
}

export function averageCompletedOutage(outages) {
  const durations = outages.filter(outage => outage.end).map(outage => Date.parse(outage.end) - Date.parse(outage.start))
    .filter(duration => Number.isFinite(duration) && duration >= 0);
  return durations.length ? durations.reduce((sum, duration) => sum + duration, 0) / durations.length : null;
}
