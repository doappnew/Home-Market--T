import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { askReceiveScopes } from '../pi.js';

const MESSAGES = {
  desactive: 'Le test n\'est pas actif pour le moment.',
  ferme: 'Le test est fermé.',
  deja_recu: 'Vous avez déjà reçu votre envoi de test.',
  complet: 'Les 5 places du test sont prises.',
  occupe: 'Un autre envoi est en cours, réessayez dans une minute.',
  pi_uid_manquant: 'Reconnectez-vous avec Pi en acceptant l\'autorisation de paiement.',
  reseau_non_testnet: 'Envoi bloqué : ce n\'est pas le réseau Testnet.',
  creation_paiement: 'Pi a refusé de créer l\'envoi. Réessayez plus tard.',
  envoi_impossible: 'L\'envoi a échoué, rien n\'a été débité. Vous pouvez réessayer.',
  a_verifier: 'Résultat incertain : l\'équipe vérifie. Ne recommencez pas.',
  autorisation: 'Autorisez l\'accès à votre portefeuille Pi (wallet) puis réessayez.',
  erreur_serveur: 'Erreur du serveur. Réessayez plus tard.'
};

export default function TestReceive() {
  const { notify } = useApp();
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = () => api('/test-receive/status').then(setSt).catch(() => setSt(null));
  useEffect(() => { load(); }, []);

  if (!st?.enabled) return null; // invisible tant que la fonction est éteinte côté serveur

  const done = st.mine?.status === 'complete';
  const pending = st.mine && !done;

  const go = async () => {
    setBusy(true); setMsg('');
    try {
      try { await askReceiveScopes(); } catch { setMsg(MESSAGES.autorisation); setBusy(false); return; }
      const r = await api('/test-receive', { method: 'POST' });
      notify(r.status === 'complete' ? 'Envoi de test reçu !' : 'Envoi parti, finalisation en cours');
    } catch (e) {
      setMsg(MESSAGES[e.data?.error] || MESSAGES.erreur_serveur);
    }
    setBusy(false);
    load();
  };

  return (
    <div className="order">
      <b>Test de réception (Testnet)</b>
      <small>Recevez quelques Test-Pi de Home Market. Places restantes : {st.remaining}</small>
      {done && <p>✅ Reçu : {st.mine.amount_pi} Test-π</p>}
      {pending && <p className="muted">Envoi en cours de traitement…</p>}
      {msg && <p className="notice">{msg}</p>}
      {!st.mine && (
        <button className="btn sm" disabled={busy || !st.open || st.remaining <= 0} onClick={go}>
          {busy ? 'Envoi en cours…' : 'Recevoir mon envoi de test (Testnet)'}
        </button>
      )}
    </div>
  );
}
