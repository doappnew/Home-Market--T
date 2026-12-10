import { api, setToken } from './api.js';

let initialised = false;
export const hasPi = () => typeof window !== 'undefined' && !!window.Pi;

// Prépare le SDK dès l'ouverture de l'application (sans attendre le premier clic)
export function warmPi() {
  let n = 0;
  const t = setInterval(() => { if (hasPi() || ++n > 20) { clearInterval(t); if (hasPi()) init(); } }, 250);
}

function init() {
  if (!initialised && hasPi()) {
    window.Pi.init({ version: '2.0' }); // pas de sandbox ici : à régler dans le Developer Portal
    initialised = true;
  }
}

// Paiement interrompu retrouvé à la connexion : le serveur décide quoi en faire
const onIncompletePaymentFound = (payment) => api('/payments/incomplete', { method: 'POST', body: { payment } }).catch(() => {});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withTimeout = (p, ms, code) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(code)), ms))]);

// Le script du SDK peut arriver en retard (réseau lent) : on l'attend un peu avant de conclure
async function waitForPi(ms = 6000) {
  const end = Date.now() + ms;
  while (!hasPi() && Date.now() < end) await sleep(250);
  return hasPi();
}

async function loginOnServer(accessToken) {
  // L'hébergement gratuit peut dormir (~50 s) : on réessaie une fois en cas d'erreur réseau / 5xx
  for (let i = 0; ; i++) {
    try {
      return await api('/auth/login', { method: 'POST', body: { accessToken } });
    } catch (e) {
      const transient = !e.status || e.status >= 500;
      if (transient && i === 0) { await sleep(2500); continue; }
      throw e.status ? e : new Error('reseau');
    }
  }
}

export async function piLogin() {
  if (!(await waitForPi())) throw new Error('pi_browser_requis');
  init();
  let auth;
  try {
    auth = await withTimeout(window.Pi.authenticate(['username', 'payments'], onIncompletePaymentFound), 60000, 'pi_delai');
  } catch (e) {
    if (e.message === 'pi_delai') throw e;
    const raw = typeof e === 'string' ? e : e?.message || e?.error || JSON.stringify(e || {});
    console.warn('Pi.authenticate a échoué:', raw);
    throw Object.assign(new Error('pi_refuse'), { detail: String(raw).slice(0, 80) });
  }
  if (!auth?.accessToken) throw new Error('pi_refuse');
  // Seul le jeton est envoyé ; le serveur le vérifie auprès de Pi
  const { token, user } = await loginOnServer(auth.accessToken);
  setToken(token);
  return user;
}

export function payOrder(order, { onDone, onCancel, onError }) {
  init();
  window.Pi.createPayment(
    {
      amount: Number(order.total_pi),
      memo: `Home Market ${order.number}`,
      metadata: { orderId: order.id }
    },
    {
      onReadyForServerApproval: (paymentId) =>
        api('/payments/approve', { method: 'POST', body: { paymentId, orderId: order.id } }).catch(onError),
      onReadyForServerCompletion: (paymentId, txid) =>
        api('/payments/complete', { method: 'POST', body: { paymentId, txid } }).then(onDone).catch(onError),
      onCancel: () => api('/payments/cancel', { method: 'POST', body: { orderId: order.id } }).finally(onCancel),
      onError: (e) => onError(e)
    }
  );
}

// Le test de réception (paiement application -> pionnier) exige la permission wallet_address :
// sans elle, Pi répond « missing_scope ». On la demande juste avant l'envoi, dans la même session.
export async function askReceiveScopes() {
  if (!hasPi()) throw new Error('pi_browser_requis');
  init();
  await window.Pi.authenticate(['username', 'payments', 'wallet_address'], onIncompletePaymentFound);
}
