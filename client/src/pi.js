import { api, setToken } from './api.js';

let initialised = false;
export const hasPi = () => typeof window !== 'undefined' && !!window.Pi;

function init() {
  if (!initialised && hasPi()) {
    window.Pi.init({ version: '2.0' }); // pas de sandbox ici : à régler dans le Developer Portal
    initialised = true;
  }
}

// Paiement interrompu retrouvé à la connexion : le serveur décide quoi en faire
const onIncompletePaymentFound = (payment) => api('/payments/incomplete', { method: 'POST', body: { payment } }).catch(() => {});

export async function piLogin() {
  if (!hasPi()) throw new Error('pi_browser_requis');
  init();
  const auth = await window.Pi.authenticate(['username', 'payments'], onIncompletePaymentFound);
  // Seul le jeton est envoyé ; le serveur le vérifie auprès de Pi
  const { token, user } = await api('/auth/login', { method: 'POST', body: { accessToken: auth.accessToken } });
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
