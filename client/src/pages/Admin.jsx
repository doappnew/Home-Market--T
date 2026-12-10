import AddressView from '../components/AddressView.jsx';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { STATUS, fmt } from '../constants.js';
import AdminStats from '../components/AdminStats.jsx';
import SellerCatalog from '../components/SellerCatalog.jsx';

export default function Admin() {
  const { user, notify } = useApp();
  const [stats, setStats] = useState(null);
  const [sellers, setSellers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cats, setCats] = useState([]);
  const [catName, setCatName] = useState('');
  const [products, setProducts] = useState([]);

  const load = () => {
    api('/admin/stats').then(setStats).catch(() => {});
    api('/admin/sellers').then(setSellers).catch(() => {});
    api('/admin/orders').then(setOrders).catch(() => {});
    api('/categories').then(setCats).catch(() => {});
    api('/seller/products').then(setProducts).catch(() => {});
  };
  useEffect(() => { if (user?.role === 'admin') load(); }, [user]);

  if (user?.role !== 'admin') return <div className="empty"><span>🔒</span><p>Accès réservé à l'administrateur.</p></div>;

  const sellerAction = async (id, body) => { await api('/admin/sellers/' + id, { method: 'POST', body }); notify('Boutique mise à jour'); load(); };
  const addCat = async (e) => {
    e.preventDefault();
    try { await api('/admin/categories', { method: 'POST', body: { name: catName } }); setCatName(''); load(); }
    catch { notify('Catégorie invalide ou existante'); }
  };
  const toggleCat = async (c) => { await api('/admin/categories/' + c.id, { method: 'PATCH', body: { active: !c.active } }); load(); };

  const T = stats && [
    ['Clients', stats.clients], ['Vendeurs', stats.sellers], ['Produits', stats.products], ['Commandes', stats.orders],
    ['En préparation', stats.preparing], ['Livrées', stats.delivered], ['Ventes', fmt(stats.revenue_pi)], ['Commissions', fmt(stats.commissions_pi)]
  ];

  return (
    <>
      <h2>🛠️ Administration</h2>
      {T && <div className="stats grid4">{T.map(([l, v]) => <div key={l}><b>{v}</b><span>{l}</span></div>)}</div>}

      <AdminStats />

      <SellerCatalog products={products} cats={cats} reload={load} />

      <h3>Boutiques</h3>
      {sellers.map((s) => (
        <div className="line" key={s.id}>
          <div className="li"><b>{s.shop_name}</b><small>@{s.users?.username} · {s.status} · commission {s.commission_rate}%</small></div>
          <div className="lp">
            {s.status !== 'valide' && <button className="btn sm" onClick={() => sellerAction(s.id, { status: 'valide' })}>Valider</button>}
            {s.status === 'valide' && <button className="btn sm ghost" onClick={() => sellerAction(s.id, { status: 'suspendu' })}>Suspendre</button>}
          </div>
        </div>
      ))}
      {!sellers.length && <p className="muted">Aucune boutique inscrite.</p>}

      <h3>Catégories</h3>
      <form className="search" onSubmit={addCat}>
        <input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Nouvelle catégorie" />
        <button className="btn">Ajouter</button>
      </form>
      <div className="chips">{cats.map((c) => <button key={c.id} className={c.active ? 'on' : ''} onClick={() => toggleCat(c)}>{c.icon} {c.name}</button>)}</div>

      <h3>Dernières commandes</h3>
      {orders.map((o) => (
        <div className="order" key={o.id}>
          <div className="oh"><b>{o.number}</b><span className={`st ${o.status}`}>{STATUS[o.status] || o.status}</span><b>{fmt(o.total_pi)}</b></div>
          <small>@{o.users?.username} · {new Date(o.created_at).toLocaleString('fr-FR')}</small>
          {o.delivery_mode === 'livraison' && <AddressView a={o.address_snapshot} />}
        </div>
      ))}
    </>
  );
}
