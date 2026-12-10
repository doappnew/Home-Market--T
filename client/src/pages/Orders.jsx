import AddressView from '../components/AddressView.jsx';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { payOrder } from '../pi.js';
import { useApp } from '../store.jsx';
import { STATUS, fmt, fmtQty, fmtWeightG } from '../constants.js';

const itemText = (i) => {
  if (i.packaging_label) return `${i.quantity} × ${i.packaging_label}${i.reference_weight_g ? ` (≈ ${fmtWeightG(i.reference_weight_g)})` : ''} · ${i.name}`;
  return `${fmtQty(i.quantity, i.unit)} · ${i.name}`;
};

export default function Orders() {
  const { user, login, notify } = useApp();
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => api('/orders').then(setList).catch(() => setList([]));
  useEffect(() => { if (user) load(); }, [user]);

  if (!user) return <div className="empty"><span>📦</span><p>Connectez-vous pour suivre vos commandes.</p><button className="btn" onClick={login}>Connexion Pi</button></div>;
  if (list === null) return <p className="muted">Chargement…</p>;
  if (!list.length) return <div className="empty"><span>📦</span><p>Aucune commande pour le moment.</p></div>;

  const received = async (id) => {
    try { await api(`/orders/${id}/confirm-received`, { method: 'POST' }); notify('Réception confirmée'); load(); }
    catch { notify('Action impossible'); }
  };
  const pay = (o) => {
    setBusy(true);
    payOrder(o, {
      onDone: () => { setBusy(false); notify(`Commande ${o.number} payée`); load(); },
      onCancel: () => { setBusy(false); notify('Paiement annulé'); load(); },
      onError: () => { setBusy(false); notify('Le paiement a échoué'); load(); }
    });
  };
  // Montant définitif accepté -> seulement alors le paiement Pi est lancé
  const acceptAndPay = async (o) => {
    try { const q = await api(`/orders/${o.id}/accept-amount`, { method: 'POST' }); pay({ ...o, ...q }); }
    catch { notify('Action impossible'); load(); }
  };
  const refuse = async (o) => {
    try { await api(`/orders/${o.id}/refuse-amount`, { method: 'POST' }); notify('Commande annulée'); load(); }
    catch { notify('Action impossible'); }
  };

  return (
    <>
      <h2>Mes commandes</h2>
      {list.map((o) => (
        <div className="order" key={o.id}>
          <div className="oh"><b>{o.number}</b><span className={`st ${o.status}`}>{STATUS[o.status] || o.status}</span></div>
          <small>{new Date(o.created_at).toLocaleString('fr-FR')}</small>
          {o.delivery_mode === 'livraison' && <AddressView a={o.address_snapshot} />}
          <ul>
            {o.order_items.map((i) => (
              <li key={i.id}>
                {itemText(i)}
                {i.weigh_status === 'a_peser' && <em> — demandé : {fmtQty(i.requested_qty, i.unit)}, à peser</em>}
                {i.weigh_status === 'pese' && <em> — pesé, {fmt(i.line_total_pi)}</em>}
              </li>
            ))}
          </ul>
          {o.status === 'demande_poids' ? (
            <>
              <p className="muted">Le vendeur prépare et pèse vos produits. Le montant définitif vous sera proposé avant tout paiement.</p>
              <button className="btn sm ghost" onClick={() => refuse(o)}>Annuler la demande</button>
            </>
          ) : (
            <div className="sum total"><span>{o.status === 'montant_propose' ? 'Montant définitif' : 'Total'}</span><b>{fmt(o.total_pi)}</b></div>
          )}
          {o.status === 'montant_propose' && (
            <div className="two">
              <button className="btn sm" disabled={busy} onClick={() => acceptAndPay(o)}>Accepter et payer en Pi</button>
              <button className="btn sm ghost" disabled={busy} onClick={() => refuse(o)}>Refuser</button>
            </div>
          )}
          {o.status === 'en_attente_paiement' && <button className="btn sm" disabled={busy} onClick={() => pay(o)}>Payer en Pi</button>}
          {o.status === 'en_livraison' && <button className="btn sm" onClick={() => received(o.id)}>J'ai reçu ma commande</button>}
        </div>
      ))}
    </>
  );
}
