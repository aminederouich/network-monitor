const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

function createOutageJournal(filePath) {
  let outages;
  try {
    outages = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw new Error(`Impossible de lire le journal des coupures : ${error.message}`, { cause: error });
    }
    outages = [];
  }
  if (!Array.isArray(outages) || outages.some((outage, index) =>
    !outage || typeof outage.id !== 'string' ||
    typeof outage.start !== 'string' || !Number.isFinite(Date.parse(outage.start)) ||
    (outage.end !== null && (typeof outage.end !== 'string' || !Number.isFinite(Date.parse(outage.end)))) ||
    (outage.end === null && index !== outages.length - 1)
  )) {
    throw new Error('Journal des coupures invalide : vérifiez le fichier avant de redémarrer.');
  }

  function record(alive, date = new Date()) {
    const active = outages.at(-1);
    if ((alive && (!active || active.end !== null)) || (!alive && active?.end === null)) return false;
    const timestamp = date.toISOString();
    const next = alive
      ? [...outages.slice(0, -1), { ...active, end: timestamp }]
      : [...outages, { id: randomUUID(), start: timestamp, end: null }];
    const tempPath = `${filePath}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(tempPath, JSON.stringify(next, null, 2), 'utf8');
      fs.renameSync(tempPath, filePath);
    } catch (error) {
      throw new Error(`Impossible d'enregistrer le journal des coupures : ${error.message}`, { cause: error });
    }
    outages = next;
    return true;
  }

  return { record, getOutages: () => outages.map(outage => ({ ...outage })) };
}

module.exports = { createOutageJournal };
