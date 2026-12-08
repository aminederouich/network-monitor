const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAvailabilityStore } = require('../availability-store');

const DAY = 24 * 60 * 60 * 1000;

test('disponibilité exacte sur les mesures des fenêtres 24 h et 7 jours après redémarrage', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-availability-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const now = Date.parse('2026-02-10T12:00:00Z');
  const store = createAvailabilityStore(dir, now - 7 * DAY);
  store.record(true, now - 7 * DAY);
  store.record(false, now - DAY - 1);
  store.record(true, now - DAY);
  store.record(false, now);
  assert.deepEqual(store.getAvailability(now), {
    day: { successes: 1, total: 2, percent: 50 },
    week: { successes: 2, total: 4, percent: 50 }
  });
  const restarted = createAvailabilityStore(dir, now);
  assert.deepEqual(restarted.getAvailability(now), store.getAvailability(now));
  assert.deepEqual(restarted.getAvailability(now + 1), {
    day: { successes: 0, total: 1, percent: 0 },
    week: { successes: 1, total: 3, percent: 33.33 }
  });
  assert.equal(restarted.getAvailability(now + 8 * DAY).week.percent, null);
});

test('signale les données incomplètes et une horloge reculée', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-availability-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const now = Date.parse('2026-02-10T12:00:00Z');
  const store = createAvailabilityStore(dir, now);
  store.record(true, now);
  assert.throws(() => store.record(false, now - 1), /horloge système invalide/);
  fs.appendFileSync(path.join(dir, 'observations-2026-02-10.csv'), 'incomplet');
  assert.throws(() => createAvailabilityStore(dir, now), /Fichier incomplet/);
});

test('supprime uniquement les fichiers de mesures entièrement hors fenêtre', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-availability-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const now = Date.parse('2026-02-10T12:00:00Z');
  fs.writeFileSync(path.join(dir, 'observations-2026-02-02.csv'), `${now - 8 * DAY},1\n`);
  fs.writeFileSync(path.join(dir, 'observations-2026-02-03.csv'), `${now - 7 * DAY},1\n`);
  fs.writeFileSync(path.join(dir, 'autre.csv'), 'ne pas supprimer');
  const store = createAvailabilityStore(dir, now);
  store.record(true, now);
  assert.equal(fs.existsSync(path.join(dir, 'observations-2026-02-02.csv')), false);
  assert.equal(fs.existsSync(path.join(dir, 'observations-2026-02-03.csv')), true);
  assert.equal(fs.readFileSync(path.join(dir, 'autre.csv'), 'utf8'), 'ne pas supprimer');
});
