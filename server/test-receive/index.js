import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { db, config, piFetch, requireAuth } from '../lib.js';
import { createTestReceive } from './core.js';
import { createChain } from './chain.js';

const OPEN_STATES = ['reserve', 'envoi', 'envoye', 'a_verifier'];

// Accès base de données : uniquement des colonnes non sensibles.
const store = {
  async reserve(userId, piUid, amount) {
    const { data, error } = await db.rpc('reserve_test_receive', { p_user: userId, p_pi_uid: piUid, p_amount: amount });
    if (error) return { code: 'erreur_base' };
    if (typeof data === 'string' && data.startsWith('ok:')) return { code: 'ok', claimId: data.slice(3) };
    return { code: data || 'erreur_base' };
  },
  async setPayment(id, paymentId) {
    await db.from('test_receive_claims').update({ payment_id: paymentId, updated_at: new Date().toISOString() }).eq('id', id);
  },
  async setTx(id, txid) {
    await db.from('test_receive_claims').update({ txid, status: 'envoye', updated_at: new Date().toISOString() }).eq('id', id);
  },
  async setStatus(id, status, errorCode = null) {
    await db.from('test_receive_claims').update({ status, error_code: errorCode, updated_at: new Date().toISOString() }).eq('id', id);
  },
  async summary(userId) {
    const { data: s } = await db.from('test_receive_settings').select('open, max_slots').eq('id', 1).single();
    const { count } = await db.from('test_receive_claims').select('*', { count: 'exact', head: true }).neq('status', 'echoue');
    const { data: mine } = await db.from('test_receive_claims').select('status, amount_pi').eq('user_id', userId).neq('status', 'echoue').maybeSingle();
    return { open: !!s?.open, remaining: Math.max(0, (s?.max_slots ?? 5) - (count || 0)), mine: mine || null };
  },
  async stale() {
    const cutoff = new Date(Date.now() - 60_000).toISOString();
    const { data } = await db.from('test_receive_claims').select('id, status, payment_id, txid')
      .in('status', ['reserve', 'envoi', 'envoye']).lt('updated_at', cutoff).limit(10);
    return data || [];
  }
};

const pi = {
  createPayment: (payment) => piFetch('/payments', { method: 'POST', useKey: true, body: { payment } }),
  complete: async (id, txid) => {
    const r = await piFetch(`/payments/${id}/complete`, { method: 'POST', useKey: true, body: { txid } });
    return { ok: r.ok, status: r.status, alreadyCompleted: r.data?.error === 'already_completed' };
  },
  cancel: (id) => piFetch(`/payments/${id}/cancel`, { method: 'POST', useKey: true }).catch(() => {}),
  get: (id) => piFetch(`/payments/${id}`, { useKey: true })
};

// Journal : étape + code d'erreur seulement. Jamais de jeton, de clé ni de phrase secrète.
const log = async (claimId, step, errorCode = null) => {
  console.log(`test-receive: ${step}${errorCode ? ' ' + errorCode : ''}`);
  await db.from('test_receive_events').insert({ claim_id: claimId, step, error_code: errorCode });
};

// Éteint sauf si TEST_RECEIVE_ENABLED=1, PI_API_KEY et WALLET_PRIVATE_SEED sont définis et valides.
function build() {
  const flag = process.env.TEST_RECEIVE_ENABLED === '1';
  if (!flag || !config.piApiKey || !(process.env.WALLET_PRIVATE_SEED || process.env.WALLET_PRIVATE_KEY)) return createTestReceive({ enabled: false, store, pi, log });
  let chain;
  try {
    chain = createChain((process.env.WALLET_PRIVATE_SEED || process.env.WALLET_PRIVATE_KEY));
  } catch {
    console.error('test-receive: phrase secrète du portefeuille invalide, fonction éteinte');
    return createTestReceive({ enabled: false, store, pi, log });
  }
  console.log('test-receive: activé (Pi Testnet uniquement)');
  return createTestReceive({ enabled: true, amount: Number(process.env.TEST_RECEIVE_AMOUNT) || 0.1, store, pi, chain, log });
}

export function mountTestReceive(app) {
  const svc = build();
  const r = Router();
  r.use(rateLimit({ windowMs: 60_000, limit: 10 }));
  r.get('/status', requireAuth, async (req, res) => res.json(await svc.status(req.user)));
  r.post('/', requireAuth, async (req, res) => {
    // pi_uid vient de la base (compte connecté), jamais du navigateur
    const out = await svc.claim(req.user);
    res.status(out.error ? 409 : 200).json(out);
  });
  app.use('/api/test-receive', r);
  if (svc.amount && process.env.TEST_RECEIVE_ENABLED === '1') setInterval(() => svc.recover().catch(() => {}), 60_000).unref();
}
