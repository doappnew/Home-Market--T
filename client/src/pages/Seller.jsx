import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { UNITS, STATUS, fmt } from '../constants.js';

const EMPTY = { name: '', description: '', price_pi: '', unit: 'kg', stock: '', origin: '', category_id: '', image_url: '', is_wholesale: false };

export default function Seller() {
  const { user, login, notify } = useApp();
  const [seller, setSeller] = useState(undefined);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState(null);
  const [cats, setCats] = useState([]);
  const [form, setForm] = useState(EMPTY);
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

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const add = async (e) => {
    e.preventDefault();
    try { await api('/seller/products', { method: 'POST', body: form }); notify('Produit publié'); setForm(EMPTY); load(); }
    catch { notify('Vérifiez les champs du produit'); }
  };
  const patch = async (id, body) => { await api('/seller/products/' + id, { method: 'PATCH', body }); load(); };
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
          <small>{o.quantity} {o.unit} · {o.name} · {fmt(o.line_total_pi)}</small>
          {NEXT[o.orders.status] && <button className="btn sm" onClick={() => advance(o.orders.id, NEXT[o.orders.status])}>Passer à : {STATUS[NEXT[o.orders.status]]}</button>}
        </div>
      ))}

      <h3>Ajouter un produit</h3>
      <form className="form" onSubmit={add}>
        <input placeholder="Nom *" value={form.name} onChange={set('name')} required />
        <textarea placeholder="Description" value={form.description} onChange={set('description')} />
        <input placeholder="Prix en π *" type="number" step="0.0001" min="0" value={form.price_pi} onChange={set('price_pi')} required />
        <select value={form.unit} onChange={set('unit')}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select>
        <input placeholder="Stock" type="number" min="0" value={form.stock} onChange={set('stock')} />
        <select value={form.category_id} onChange={set('category_id')}><option value="">Catégorie</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <input placeholder="Provenance (facultatif)" value={form.origin} onChange={set('origin')} />
        <input placeholder="URL de la photo" value={form.image_url} onChange={set('image_url')} />
        <label><input type="checkbox" checked={form.is_wholesale} onChange={set('is_wholesale')} /> Vente en gros</label>
        <button className="btn full">Publier</button>
      </form>

      <h3>Mes produits</h3>
      {products.map((p) => (
        <div className="line" key={p.id}>
          <div className="li"><b>{p.name}</b><small>{fmt(p.price_pi)} / {p.unit} · stock {p.inventory?.stock ?? 0}{!p.active && ' · masqué'}</small></div>
          <div className="lp">
            <button className="btn sm ghost" onClick={() => { const s = prompt('Nouveau stock', p.inventory?.stock ?? 0); if (s !== null && s !== '') patch(p.id, { stock: Number(s) }); }}>Stock</button>
            <button className="btn sm ghost" onClick={() => patch(p.id, { active: !p.active })}>{p.active ? 'Masquer' : 'Publier'}</button>
          </div>
        </div>
      ))}
    </>
  );
}
