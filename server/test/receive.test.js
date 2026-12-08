import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestReceive, NETWORK, MAX_AMOUNT } from '../test-receive/core.js';

const SEED = 'SFAKESEEDFORTESTSONLY000000000000000000000000000000000';

function setup(over = {}) {
  const calls = { create: [], cancel: [], complete: [], send: [], status: [], logs: [] };
  const store = {
    reserve: async () => over.reserve ?? { code: 'ok', claimId: 'c1' },
    setPayment: async () => {},
    setTx: async () => {},
    setStatus: async (id, s, e) => calls.status.push([s, e]),
    summary: async () => ({ open: true, remaining: 5, mine: null }),
    stale: async () => over.stale ?? []
  };
  const pi = {
    createPayment: async (p) => { calls.create.push(p); return over.created ?? { ok: true, data: { identifier: 'PAY1', network: NETWORK, to_address: 'GDEST', from_address: 'GAPP' } }; },
    cancel: async (id) => calls.cancel.push(id),
    complete: async (id, txid) => { calls.complete.push([id, txid]); return (over.completeResults || [{ ok: true }]).shift() ?? { ok: true }; },
    get: async () => over.get ?? { ok: true, data: {} }
  };
  const chain = {
    send: async (a) => { calls.send.push(a); if (over.sendError) throw over.sendError; return 'TX1'; }
  };
  const log = async (id, step, code) => calls.logs.push([step, code]);
  const svc = createTestReceive({ enabled: over.enabled ?? true, amount: over.amount, store, pi, chain, log });
  return { svc, calls };
}
const user = { id: 'u1', pi_uid: 'pi-123' };

test('fonction éteinte : aucun appel Pi ni blockchain', async () => {
  const { svc, calls } = setup({ enabled: false });
  assert.deepEqual(await svc.claim(user), { error: 'desactive' });
  assert.equal(calls.create.length + calls.send.length, 0);
});

test('sans pi_uid enregistré : refusé', async () => {
  const { svc } = setup();
  assert.deepEqual(await svc.claim({ id: 'u1' }), { error: 'pi_uid_manquant' });
});

for (const code of ['ferme', 'deja_recu', 'complet', 'occupe']) {
  test(`réservation refusée (${code}) : rien n'est créé`, async () => {
    const { svc, calls } = setup({ reserve: { code } });
    assert.deepEqual(await svc.claim(user), { error: code });
    assert.equal(calls.create.length, 0);
    assert.equal(calls.send.length, 0);
  });
}

test('montant plafonné à 1 quelle que soit la configuration', async () => {
  const { svc, calls } = setup({ amount: 500 });
  await svc.claim(user);
  assert.equal(svc.amount, MAX_AMOUNT);
  assert.equal(calls.create[0].amount, MAX_AMOUNT);
  assert.equal(calls.send[0].amount, MAX_AMOUNT);
});

test('montant par défaut 0,1 et uid pris de la base', async () => {
  const { svc, calls } = setup();
  await svc.claim(user);
  assert.equal(calls.create[0].amount, 0.1);
  assert.equal(calls.create[0].uid, 'pi-123');
});

test('réseau autre que Pi Testnet : annulation, aucun envoi', async () => {
  const { svc, calls } = setup({ created: { ok: true, data: { identifier: 'PAY1', network: 'Pi Network', to_address: 'GDEST' } } });
  assert.deepEqual(await svc.claim(user), { error: 'reseau_non_testnet' });
  assert.deepEqual(calls.cancel, ['PAY1']);
  assert.equal(calls.send.length, 0);
  assert.deepEqual(calls.status.at(-1), ['echoue', 'reseau_non_testnet']);
});

test('parcours complet : envoi puis finalisation avec le txid', async () => {
  const { svc, calls } = setup();
  assert.deepEqual(await svc.claim(user), { ok: true, status: 'complete' });
  assert.deepEqual(calls.send[0], { destination: 'GDEST', amount: 0.1, memo: 'PAY1', from: 'GAPP' });
  assert.deepEqual(calls.complete, [['PAY1', 'TX1']]);
});

test('finalisation : un échec puis une réussite = 2 essais', async () => {
  const { svc, calls } = setup({ completeResults: [{ ok: false, status: 500 }, { ok: true }] });
  assert.equal((await svc.claim(user)).status, 'complete');
  assert.equal(calls.complete.length, 2);
});

test('finalisation échoue deux fois : reste « envoye » pour la reprise, sans renvoi', async () => {
  const { svc, calls } = setup({ completeResults: [{ ok: false, status: 500 }, { ok: false, status: 500 }] });
  assert.deepEqual(await svc.claim(user), { ok: true, status: 'envoye' });
  assert.equal(calls.complete.length, 2);
  assert.equal(calls.send.length, 1);
});

test('envoi refusé par le réseau (échec sûr) : annulation et place libérée', async () => {
  const { svc, calls } = setup({ sendError: Object.assign(new Error('x'), { code: 'op_underfunded', notSent: true }) });
  assert.deepEqual(await svc.claim(user), { error: 'envoi_impossible' });
  assert.deepEqual(calls.cancel, ['PAY1']);
  assert.deepEqual(calls.status.at(-1), ['echoue', 'op_underfunded']);
});

test('envoi incertain (délai réseau) : « a_verifier », jamais d’annulation ni de renvoi', async () => {
  const { svc, calls } = setup({ sendError: Object.assign(new Error('x'), { code: 'reseau' }) });
  assert.deepEqual(await svc.claim(user), { error: 'a_verifier' });
  assert.equal(calls.cancel.length, 0);
  assert.equal(calls.send.length, 1);
  assert.deepEqual(calls.status.at(-1), ['a_verifier', 'reseau']);
});

test('deux demandes simultanées : une seule passe', async () => {
  const { svc, calls } = setup();
  const [a, b] = await Promise.all([svc.claim(user), svc.claim({ id: 'u2', pi_uid: 'pi-456' })]);
  assert.equal([a, b].filter((r) => r.ok).length, 1);
  assert.equal([a, b].filter((r) => r.error === 'occupe').length, 1);
  assert.equal(calls.send.length, 1);
});

test('reprise : un envoi parti est finalisé, sans nouvel envoi', async () => {
  const { svc, calls } = setup({ stale: [{ id: 'c1', status: 'envoye', payment_id: 'PAY1', txid: 'TX1' }] });
  await svc.recover();
  assert.deepEqual(calls.complete, [['PAY1', 'TX1']]);
  assert.equal(calls.send.length, 0);
});

test('reprise : « envoi » sans txid connu de Pi → à vérifier, pas de renvoi', async () => {
  const { svc, calls } = setup({ stale: [{ id: 'c1', status: 'envoi', payment_id: 'PAY1', txid: null }], get: { ok: true, data: { transaction: null } } });
  await svc.recover();
  assert.equal(calls.send.length, 0);
  assert.deepEqual(calls.status.at(-1), ['a_verifier', 'txid_introuvable']);
});

test('les journaux ne contiennent jamais de secret', async () => {
  const err = Object.assign(new Error(`erreur avec ${SEED}`), { code: 'reseau' });
  const { svc, calls } = setup({ sendError: err });
  await svc.claim(user);
  const dump = JSON.stringify([calls.logs, calls.status]);
  assert.ok(!dump.includes(SEED));
  assert.ok(!dump.includes('SFAKESEED'));
});
