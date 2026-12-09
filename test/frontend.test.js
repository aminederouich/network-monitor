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
const { render, screen, fireEvent, cleanup, act } = require('@testing-library/react');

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

  act(() => MockWebSocket.current.onclose());
  assert.ok(screen.getByText('En attente de mesures'));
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
