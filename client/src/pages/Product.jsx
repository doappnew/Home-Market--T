import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { fmt } from '../constants.js';

export default function Product() {
  const { id } = useParams();
  const { addToCart, user, notify } = useApp();
  const nav = useNavigate();
  const [p, setP] = useState(null);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    api('/products/' + id).then((d) => { setP(d); setQty(Number(d.min_qty) || 1); }).catch(() => nav('/'));
  }, [id]);
  if (!p) return <p className="muted">Chargement…</p>;

  const step = Number(p.step_qty) || 1;
  const min = Number(p.min_qty) || step;
  const quick = p.unit === 'kg' ? [0.5, 1, 2, 5] : [];
  const fav = async () => {
    if (!user) return notify('Connectez-vous avec Pi');
    const r = await api('/favorites/' + p.id, { method: 'POST' });
    notify(r.favorite ? 'Ajouté aux favoris' : 'Retiré des favoris');
  };

  return (
    <div className="detail">
      <div className="hero">{p.images?.[0] ? <img src={p.images[0]} alt={p.name} /> : <span>🛒</span>}</div>
      <h2>{p.name}</h2>
      <p className="price big">{fmt(p.final_price_pi)} <small>/ {p.unit}</small>{p.promo_percent > 0 && <s>{fmt(p.price_pi)}</s>}</p>
      <p className="muted">{p.stock > 0 ? `En stock : ${p.stock} ${p.unit}` : 'Épuisé'}{p.origin && ` · Provenance : ${p.origin}`}</p>
      {p.description && <p>{p.description}</p>}
      {quick.length > 0 && (
        <div className="chips">
          {quick.map((x) => <button key={x} className={qty === x ? 'on' : ''} onClick={() => setQty(x)}>{x < 1 ? '500 g' : `${x} kg`}</button>)}
        </div>
      )}
      <div className="qty">
        <button onClick={() => setQty(Math.max(min, +(qty - step).toFixed(3)))} aria-label="Diminuer">−</button>
        <input type="number" value={qty} step={step} min={min} onChange={(e) => setQty(Number(e.target.value))} aria-label="Quantité" />
        <button onClick={() => setQty(+(qty + step).toFixed(3))} aria-label="Augmenter">+</button>
      </div>
      <button className="btn full" disabled={p.stock < qty || qty < min} onClick={() => addToCart(p, qty)}>
        Ajouter au panier · {fmt(p.final_price_pi * qty)}
      </button>
      <button className="btn ghost full" onClick={fav}>♡ Favori</button>
      <h3>Avis clients</h3>
      {p.reviews.length ? p.reviews.map((r, i) => <p key={i}>{'★'.repeat(r.rating)} {r.comment}</p>) : <p className="muted">Pas encore d'avis.</p>}
    </div>
  );
}
