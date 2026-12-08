const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseAndroidPing } = require('../android-ping');

test('interprète une réponse et une absence de réponse Android', () => {
  assert.deepEqual(parseAndroidPing(0, '64 bytes from 8.8.8.8: icmp_seq=1 ttl=117 time=24 ms\n', ''), {
    alive: true, time: 24, packetLoss: 0
  });
  assert.deepEqual(parseAndroidPing(0, '64 bytes from 8.8.8.8: icmp_seq=1 ttl=117 time=0.7 ms\n', ''), {
    alive: true, time: 0.7, packetLoss: 0
  });
  assert.deepEqual(parseAndroidPing(1, '1 packets transmitted, 0 received, 100% packet loss\n', ''), {
    alive: false, time: 0, packetLoss: 100
  });
  assert.deepEqual(parseAndroidPing(1, '', 'ping: sendto: Network is unreachable'), {
    alive: false, time: 0, packetLoss: 100
  });
});

test('ne transforme pas une erreur de permission ou un format inconnu en coupure', () => {
  assert.throws(() => parseAndroidPing(1, '', 'socket: Operation not permitted'), /Operation not permitted/);
  assert.throws(() => parseAndroidPing(0, 'réponse inattendue', ''), /sans latence/);
});
