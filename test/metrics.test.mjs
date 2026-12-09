import { test } from 'node:test';
import assert from 'node:assert/strict';
import { averageCompletedOutage, calculateJitter, calculateJitterSeries, dailyOutages, longestCompletedOutage } from '../src/metrics.mjs';

test('jitter utilise uniquement les paires réussies parmi les dix dernières mesures', () => {
  assert.equal(calculateJitter({ latencies: [10, 20, 0, 100, 120], status: ['online', 'online', 'offline', 'online', 'online'] }), 15);
  assert.equal(calculateJitter({ latencies: [10, 0], status: ['online', 'offline'] }), null);
  assert.equal(calculateJitter({ latencies: [10, 0, 20], status: ['online', 'offline', 'online'] }), null);
  assert.equal(calculateJitter({ latencies: [0, 0], status: ['online', 'online'] }), 0);
  assert.equal(calculateJitter({ latencies: [100, ...Array(10).fill(10)], status: Array(11).fill('online') }), 0);
});

test('la courbe de jitter applique la même fenêtre à chaque mesure', () => {
  const history = { latencies: [10, 20, 0, 100, 120], status: ['online', 'online', 'offline', 'online', 'online'] };
  assert.deepEqual(calculateJitterSeries(history), [null, 10, null, 10, 15]);
  assert.deepEqual(calculateJitterSeries({ latencies: [], status: [] }), []);
  const series = calculateJitterSeries({ latencies: [100, ...Array(10).fill(10)], status: Array(11).fill('online') });
  assert.equal(series[9], 10);
  assert.equal(series[10], 0);
});

test('regroupe les coupures par date locale et ignore les coupures non terminées pour le maximum', () => {
  const date = (day, hour, minute) => new Date(2026, 0, day, hour, minute).toISOString();
  const outages = [
    { start: date(1, 10, 0), end: date(1, 10, 1) },
    { start: date(2, 10, 0), end: date(2, 10, 3) },
    { start: date(1, 12, 0), end: null }
  ];
  assert.deepEqual(dailyOutages(outages), [{ label: '02/01/2026', count: 1 }, { label: '01/01/2026', count: 2 }]);
  assert.equal(longestCompletedOutage(outages).duration, 180000);
  assert.equal(longestCompletedOutage([{ start: date(1, 0, 0), end: null }]), null);
  assert.equal(longestCompletedOutage([{ start: date(1, 1, 0), end: date(1, 0, 0) }]), null);
  assert.equal(averageCompletedOutage(outages), 120000);
  assert.equal(averageCompletedOutage([{ start: date(1, 0, 0), end: null }]), null);
});
