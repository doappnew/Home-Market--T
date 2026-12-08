import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { STATUS, fmt } from '../constants.js';

export default function Orders() {
  const { user, login, notify } = useApp();
  const [list, setList] = useState(null);

  const load = () => api('/orders').then(setList).catch(() => setList([]));
  useEffect(() => { if (user) load(); }, [user]);

  if (!user) return <div className="empty"><span>📦</span><p>Connectez-vous pour suivre vos commandes.</p><button className="btn" onClick={login}>Connexion Pi</button></div>;
  if (list === null) return <p className="muted">Chargement…</p>;
  if (!list.length) return <div className="empty"><span>📦</span><p>Aucune commande pour le moment.</p></div>;

  const received = async (id) => {
    try { await api(`/orders/${id}/confirm-received`, { method: 'POST' }); notify('Réception confirmée'); load(); }
    catch { notify('Action impossible'); }
  };

  return (
    <>
      <h2>Mes commandes</h2>
      {list.map((o) => (
        <div className="order" key={o.id}>
          <div className="oh"><b>{o.number}</b><span className={`st ${o.status}`}>{STATUS[o.status] || o.status}</span></div>
          <small>{new Date(o.created_at).toLocaleString('fr-FR')}</small>
          <ul>{o.order_items.map((i) => <li key={i.id}>{i.quantity} {i.unit} · {i.name}</li>)}</ul>
          <div className="sum total"><span>Total</span><b>{fmt(o.total_pi)}</b></div>
          {o.status === 'en_livraison' && <button className="btn sm" onClick={() => received(o.id)}>J'ai reçu ma commande</button>}
        </div>
      ))}
    </>
  );
}
