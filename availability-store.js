const fs = require('fs');
const path = require('path');

const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
const FILE_PATTERN = /^observations-(\d{4}-\d{2}-\d{2})\.csv$/;

function createAvailabilityStore(directory, initialTime = Date.now()) {
  let samples = [];
  let files = [];
  try {
    files = fs.readdirSync(directory).filter(name => FILE_PATTERN.test(name)).sort();
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`Impossible de lire les mesures de disponibilité : ${error.message}`, { cause: error });
  }
  try {
    for (const name of files) {
      const contents = fs.readFileSync(path.join(directory, name), 'utf8');
      if (contents && !contents.endsWith('\n')) throw new Error(`Fichier incomplet : ${name}`);
      for (const line of contents.split('\n')) {
        if (!line) continue;
        const match = /^(\d+),([01])$/.exec(line);
        if (!match) throw new Error(`Mesure invalide dans ${name}`);
        const time = Number(match[1]);
        if (!Number.isSafeInteger(time) || time > initialTime) throw new Error(`Date de mesure invalide dans ${name}`);
        if (time >= initialTime - WEEK) samples.push({ time, alive: match[2] === '1' });
      }
    }
  } catch (error) {
    throw new Error(`Impossible de lire les mesures de disponibilité : ${error.message}`, { cause: error });
  }
  samples.sort((a, b) => a.time - b.time);
  let headDay = 0;
  let headWeek = 0;
  let okDay = samples.filter(sample => sample.alive).length;
  let okWeek = okDay;
  let lastTime = samples.at(-1)?.time ?? 0;
  let lastPruneDay = null;

  function advance(now) {
    if (now < lastTime) throw new Error('Horloge système antérieure aux dernières mesures de disponibilité.');
    while (headDay < samples.length && samples[headDay].time < now - DAY) {
      if (samples[headDay].alive) okDay--;
      headDay++;
    }
    while (headWeek < samples.length && samples[headWeek].time < now - WEEK) {
      if (samples[headWeek].alive) okWeek--;
      headWeek++;
    }
    if (headWeek > 5000 && headWeek > samples.length / 2) {
      samples = samples.slice(headWeek);
      headDay -= headWeek;
      headWeek = 0;
    }
  }

  function prune(now) {
    const today = new Date(now).toISOString().slice(0, 10);
    if (today === lastPruneDay) return;
    const cutoffDay = new Date(now - WEEK).toISOString().slice(0, 10);
    for (const name of fs.readdirSync(directory)) {
      const match = FILE_PATTERN.exec(name);
      if (match && match[1] < cutoffDay) fs.unlinkSync(path.join(directory, name));
    }
    lastPruneDay = today;
  }

  function record(alive, time = Date.now()) {
    if (typeof alive !== 'boolean' || !Number.isSafeInteger(time) || time < lastTime) {
      throw new Error('Mesure de disponibilité ou horloge système invalide.');
    }
    try {
      fs.mkdirSync(directory, { recursive: true });
      prune(time);
      const name = `observations-${new Date(time).toISOString().slice(0, 10)}.csv`;
      fs.appendFileSync(path.join(directory, name), `${time},${alive ? 1 : 0}\n`, 'utf8');
    } catch (error) {
      throw new Error(`Impossible d'enregistrer les mesures de disponibilité : ${error.message}`, { cause: error });
    }
    samples.push({ time, alive });
    if (alive) { okDay++; okWeek++; }
    lastTime = time;
    advance(time);
  }

  function getAvailability(now = Date.now()) {
    advance(now);
    const summary = (successes, total) => ({
      successes,
      total,
      percent: total ? Math.round(successes / total * 10000) / 100 : null
    });
    return {
      day: summary(okDay, samples.length - headDay),
      week: summary(okWeek, samples.length - headWeek)
    };
  }

  advance(initialTime);
  return { record, getAvailability };
}

module.exports = { createAvailabilityStore };
