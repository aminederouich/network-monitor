const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createOutageJournal } = require('../outage-journal');

test('enregistre une seule coupure, puis son rétablissement après redémarrage', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-journal-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'outages.json');
  const journal = createOutageJournal(file);
  assert.equal(journal.record(true, new Date('2026-01-01T10:00:00Z')), false);
  assert.equal(journal.record(false, new Date('2026-01-01T10:01:00Z')), true);
  assert.equal(journal.record(false, new Date('2026-01-01T10:02:00Z')), false);
  const open = createOutageJournal(file);
  assert.equal(open.getOutages().length, 1);
  assert.equal(open.getOutages()[0].start, '2026-01-01T10:01:00.000Z');
  assert.equal(open.getOutages()[0].end, null);
  assert.equal(open.record(true, new Date('2026-01-01T10:03:00Z')), true);
  assert.equal(open.record(true, new Date('2026-01-01T10:04:00Z')), false);
  assert.equal(createOutageJournal(file).getOutages()[0].end, '2026-01-01T10:03:00.000Z');
  assert.equal(open.record(false, new Date('2026-01-01T10:05:00Z')), true);
  assert.equal(createOutageJournal(file).getOutages().length, 2);
});

test('signale un fichier invalide et les erreurs d’écriture', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-journal-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'outages.json');
  fs.writeFileSync(file, '{invalid');
  assert.throws(() => createOutageJournal(file), /Impossible de lire le journal/);
  fs.writeFileSync(file, JSON.stringify([{ id: 'a', start: 'bad', end: null }]));
  assert.throws(() => createOutageJournal(file), /Journal des coupures invalide/);
  const unwritable = path.join(dir, 'occupied');
  const journal = createOutageJournal(unwritable);
  fs.mkdirSync(unwritable);
  assert.throws(() => journal.record(false), /Impossible d'enregistrer le journal/);
  assert.deepEqual(journal.getOutages(), []);
});
