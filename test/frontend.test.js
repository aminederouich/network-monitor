const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:5173/' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.location = dom.window.location;
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = require('react');
const { render, screen, fireEvent, cleanup, act, within } = require('@testing-library/react');

class MockWebSocket {
  constructor(url) {
    this.url = url;
    MockWebSocket.current = this;
  }

  close() {
    this.onclose?.();
  }

  receive(message) {
    this.onmessage({ data: JSON.stringify(message) });
  }
}

globalThis.WebSocket = MockWebSocket;
let vite;
let App;

before(async () => {
  const { createServer } = await import('vite');
  vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' });
  ({ App } = await vite.ssrLoadModule('/src/App.jsx'));
});

afterEach(() => {
  cleanup();
});

after(async () => {
  await vite?.close();
  dom.window.close();
});

const snapshot = {
  type: 'init',
  history: { timestamps: ['10:00:00'], latencies: [12], packetLoss: [0], status: ['online'] },
  stats: { min: 12, max: 12, avg: 12 },
  outageCount: 0,
  outages: [],
  targets: []
};

test('le tableau de bord affiche les mesures après la connexion WebSocket', () => {
  window.history.replaceState({}, '', '/');
  render(React.createElement(App));
  assert.ok(screen.getByText('En attente de mesures'));
  assert.equal(MockWebSocket.current.url, 'ws://localhost:5173/monitor-ws');

  act(() => {
    MockWebSocket.current.onopen();
    MockWebSocket.current.receive(snapshot);
  });
  assert.ok(screen.getByText('Connexion opérationnelle'));
  assert.ok(screen.getByText('Dernière mesure 10:00:00'));
  const actions = screen.getByRole('button', { name: 'Alertes de coupure' }).closest('.heading-actions');
  assert.ok(within(actions).getByText('Connexion opérationnelle'));

  act(() => MockWebSocket.current.receive({
    ...snapshot,
    type: 'update',
    history: { ...snapshot.history, status: ['offline'], latencies: [0], packetLoss: [100] }
  }));
  assert.ok(within(actions).getByText('Cible inaccessible'));

  act(() => MockWebSocket.current.onclose());
  assert.ok(screen.getByText('En attente de mesures'));
});

test('propose les cibles, les alertes et l’export dans le tableau de bord', () => {
  window.history.replaceState({}, '', '/');
  render(React.createElement(App));
  const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
  assert.equal(screen.queryByRole('complementary'), null);
  assert.equal(within(nav).getByRole('link', { name: 'Vue d’ensemble' }).getAttribute('href'), '/');
  assert.equal(within(nav).getByRole('link', { name: 'Guide' }).getAttribute('href'), '/guide.html');
  assert.equal(within(nav).queryByRole('link', { name: /Exporter/ }), null);
  assert.ok(screen.getByRole('heading', { name: 'Cibles surveillées' }));
  const alerts = screen.getByRole('button', { name: 'Alertes de coupure' });
  assert.equal(alerts.getAttribute('aria-pressed'), 'false');
  const actions = alerts.closest('.heading-actions');
  assert.ok(within(actions).getByRole('region', { name: 'Cibles surveillées' }));
  assert.equal(within(actions).getByRole('link', { name: 'Exporter les données' }).getAttribute('href'), '/export.html');
  assert.equal(screen.queryByText('Votre connexion, en un coup d’œil.'), null);
});

test('affiche les résultats des trois cibles dans la carte compacte', () => {
  window.history.replaceState({}, '', '/');
  render(React.createElement(App));
  const targets = screen.getByRole('region', { name: 'Cibles surveillées' });
  assert.ok(within(targets).getByText('En attente des mesures.'));
  act(() => {
    MockWebSocket.current.onopen();
    MockWebSocket.current.receive({
      ...snapshot,
      targets: [
        { host: '8.8.8.8', status: 'online', latency: 12 },
        { host: '1.1.1.1', status: 'offline', latency: null },
        { host: '9.9.9.9', status: 'pending', latency: null }
      ]
    });
  });
  const rows = within(targets).getAllByRole('listitem');
  assert.match(rows[0].textContent, /8\.8\.8\.8.*Répond · 12 ms/);
  assert.match(rows[1].textContent, /1\.1\.1\.1.*Sans réponse/);
  assert.match(rows[2].textContent, /9\.9\.9\.9.*En attente/);
});

test('la carte active et désactive les alertes et signale les permissions refusées', async () => {
  window.history.replaceState({}, '', '/');
  let resolvePermission;
  const permission = new Promise(resolve => { resolvePermission = resolve; });
  const originalNotification = globalThis.Notification;
  const originalWindowNotification = window.Notification;
  const originalAudioContext = window.AudioContext;
  const notification = { requestPermission: () => permission };
  globalThis.Notification = notification;
  window.Notification = notification;
  window.AudioContext = class {
    constructor() { this.state = 'running'; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  };
  try {
    render(React.createElement(App));
    const button = screen.getByRole('button', { name: 'Alertes de coupure' });
    assert.equal(button.getAttribute('aria-pressed'), 'false');
    fireEvent.click(button);
    assert.equal(button.disabled, true);
    assert.equal(button.getAttribute('aria-busy'), 'true');
    await act(async () => { resolvePermission('denied'); await permission; });
    assert.equal(button.disabled, false);
    assert.equal(button.getAttribute('aria-busy'), 'false');
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    assert.ok(screen.getByText('Notifications refusées ou indisponibles dans ce navigateur.'));
    fireEvent.click(button);
    assert.equal(button.getAttribute('aria-pressed'), 'false');
    assert.ok(screen.getByText('Alertes désactivées.'));
  } finally {
    globalThis.Notification = originalNotification;
    window.Notification = originalWindowNotification;
    window.AudioContext = originalAudioContext;
  }
});

test('permet de revenir au tableau de bord depuis le guide', () => {
  window.history.replaceState({}, '', '/guide.html');
  render(React.createElement(App));
  const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
  assert.equal(within(nav).getByRole('link', { name: 'Guide' }).getAttribute('aria-current'), 'page');
  assert.equal(within(nav).getByRole('link', { name: 'Vue d’ensemble' }).getAttribute('href'), '/');
  assert.ok(screen.getByRole('heading', { name: /Guide/ }));
});

test('superpose les mesures avec une perte visible pendant une coupure', () => {
  window.history.replaceState({}, '', '/');
  render(React.createElement(App));
  assert.ok(screen.getByText('En attente des premières mesures'));

  act(() => {
    MockWebSocket.current.onopen();
    MockWebSocket.current.receive({
      ...snapshot,
      history: {
        timestamps: ['10:00:00', '10:00:01', '10:00:02', '10:00:03'],
        latencies: [10, 0, 20, 30],
        packetLoss: [0, 100, 0, 0],
        status: ['online', 'offline', 'online', 'online']
      }
    });
  });

  const chart = screen.getByRole('img', { name: 'Latence en millisecondes et perte de paquets en pourcentage' });
  const latency = chart.querySelector('g[aria-label="Latence"]');
  const loss = chart.querySelector('g[aria-label="Perte de paquets"]');
  assert.equal(latency.querySelectorAll('circle').length, 1);
  assert.equal(latency.querySelectorAll('polyline').length, 1);
  assert.equal(Number(latency.querySelector('circle').getAttribute('cx')), 0);
  assert.equal(Number(latency.querySelector('polyline').getAttribute('points').split(' ')[0].split(',')[0]), 2000 / 3);
  const lossPoints = loss.querySelector('polyline').getAttribute('points').split(' ').map(point => point.split(',').map(Number));
  assert.equal(lossPoints[1][0], 1000 / 3);
  assert.equal(lossPoints[1][1], 20);
  assert.equal(lossPoints[0][1], 180);
  assert.ok(screen.getByText(/Latence \(ms, axe gauche\)/));
  assert.ok(screen.getByText(/Perte \(%, axe droit\)/));
});

test('export désactivé sans mesures et téléchargement JSON après réception', async () => {
  window.history.replaceState({}, '', '/export.html');
  render(React.createElement(App));
  const button = screen.getByRole('button', { name: /JSON Données structurées/ });
  assert.equal(button.disabled, true);

  act(() => {
    MockWebSocket.current.onopen();
    MockWebSocket.current.receive(snapshot);
  });
  assert.equal(button.disabled, false);

  let exported;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const originalClick = dom.window.HTMLAnchorElement.prototype.click;
  URL.createObjectURL = blob => { exported = blob; return 'blob:export'; };
  URL.revokeObjectURL = () => {};
  dom.window.HTMLAnchorElement.prototype.click = () => {};
  try {
    fireEvent.click(button);
    const content = JSON.parse(await exported.text());
    assert.deepEqual(content.mesures, [{ heure: '10:00:00', latence_ms: 12, perte_pct: 0, statut: 'online' }]);
    assert.ok(screen.getByText('Export JSON préparé.'));
  } finally {
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    dom.window.HTMLAnchorElement.prototype.click = originalClick;
  }
});
