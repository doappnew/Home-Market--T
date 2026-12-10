import AddressView from '../components/AddressView.jsx';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { STATUS, fmt, fmtQty } from '../constants.js';
import SellerCatalog from '../components/SellerCatalog.jsx';

function Weigh({ item, done }) {
  const { notify } = useApp();
  const units = item.unit === 'kg' || item.unit === 'g' ? ['kg', 'g'] : item.unit === 'litre' ? ['litre', 'ml'] : [item.unit];
  const [w, setW] = useState('');
  const [u, setU] = useState(units[0]);
  const send = async () => {
    try {
      const r = await api(`/seller/order-items/${item.id}/weigh`, { method: 'POST', body: { weight: Number(w), unit: u } });
      notify(r.amount_proposed ? 'Montant définitif envoyé au client' : 'Poids enregistré');
      setW(''); done();
    } catch (e) { notify(e.message === 'stock_insuffisant' ? 'Stock insuffisant pour ce poids' : 'Poids invalide'); }
  };
  return (
    <div className="two weigh">
      <input type="number" min="0" step="0.001" placeholder={`Poids exact (${u})`} value={w} onChange={(e) => setW(e.target.value)} />
      <select value={u} onChange={(e) => setU(e.target.value)}>{units.map((x) => <option key={x}>{x}</option>)}</select>
      <button className="btn sm" disabled={!(Number(w) > 0)} onClick={send}>Envoyer le poids</button>
    </div>
  );
}

export default function Seller() {
  const { user, login, notify } = useApp();
  const [seller, setSeller] = useState(undefined);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState(null);
  const [cats, setCats] = useState([]);
  const [shop, setShop] = useState({ shopName: '', description: '', city: '' });

  const load = async () => {
    try {
      const s = await api('/seller/me');
      setSeller(s);
      if (s.status === 'valide') {
        api('/seller/products').then(setProducts);
        api('/seller/orders').then(setOrders);
        api('/seller/stats').then(setStats);
        api('/categories').then(setCats);
      }
    } catch { setSeller(null); }
  };
  useEffect(() => { if (user) load(); }, [user]);

  if (!user) return <div className="empty"><span>🏪</span><p>Connectez-vous pour accéder à l'espace vendeur.</p><button className="btn" onClick={login}>Connexion Pi</button></div>;
  if (seller === undefined) return <p className="muted">Chargement…</p>;

  if (seller === null) return (
    <>
      <h2>Devenir vendeur</h2>
      <div className="form">
        <input placeholder="Nom de la boutique *" value={shop.shopName} onChange={(e) => setShop({ ...shop, shopName: e.target.value })} />
        <input placeholder="Ville" value={shop.city} onChange={(e) => setShop({ ...shop, city: e.target.value })} />
        <textarea placeholder="Présentation de la boutique" value={shop.description} onChange={(e) => setShop({ ...shop, description: e.target.value })} />
      </div>
      <button className="btn full" onClick={async () => { try { await api('/seller/apply', { method: 'POST', body: shop }); notify('Demande envoyée'); load(); } catch { notify('Renseignez le nom de la boutique'); } }}>Envoyer ma demande</button>
    </>
  );

  if (seller.status !== 'valide') return (
    <div className="empty"><span>⏳</span><p><b>{seller.shop_name}</b> : demande {seller.status === 'suspendu' ? 'suspendue' : 'en attente de validation'} par l'administrateur.</p></div>
  );

  const advance = async (orderId, status) => {
    try { await api(`/orders/${orderId}/status`, { method: 'POST', body: { status } }); notify('Statut mis à jour'); load(); }
    catch { notify('Transition impossible'); }
  };
  const NEXT = { payee: 'acceptee', acceptee: 'en_preparation', en_preparation: 'en_livraison' };

  return (
    <>
      <h2>🏪 {seller.shop_name}</h2>
      {stats && (
        <div className="stats">
          <div><b>{stats.orders}</b><span>Ventes</span></div>
          <div><b>{fmt(stats.gross)}</b><span>Brut</span></div>
          <div><b>{fmt(stats.net)}</b><span>Net</span></div>
        </div>
      )}
      <h3>Commandes à traiter</h3>
      {!orders.length && <p className="muted">Aucune commande payée pour le moment.</p>}
      {orders.map((o) => (
        <div className="order" key={o.id}>
          <div className="oh"><b>{o.orders.number}</b><span className={`st ${o.orders.status}`}>{STATUS[o.orders.status]}</span></div>
          {o.orders.delivery_mode === 'livraison' && <AddressView a={o.orders.address_snapshot} />}
          <small>
            {o.packaging_label ? `${o.quantity} × ${o.packaging_label}` : fmtQty(o.quantity, o.unit)} · {o.name}
            {o.weigh_status === 'a_peser' ? ` · demandé : ${fmtQty(o.requested_qty, o.unit)}, à peser` : ` · ${fmt(o.line_total_pi)}`}
          </small>
          {o.orders.status === 'demande_poids' && ['a_peser', 'pese'].includes(o.weigh_status) && <Weigh item={o} done={load} />}
          {NEXT[o.orders.status] && <button className="btn sm" onClick={() => advance(o.orders.id, NEXT[o.orders.status])}>Passer à : {STATUS[NEXT[o.orders.status]]}</button>}
        </div>
      ))}

      <SellerCatalog products={products} cats={cats} reload={load} />
    </>
  );
}
