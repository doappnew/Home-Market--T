import { Link } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { fmt } from '../constants.js';

export default function ProductCard({ p }) {
  const { addToCart } = useApp();
  return (
    <div className="card">
      <Link to={`/produit/${p.id}`} className="thumb">
        {p.images?.[0] ? <img src={p.images[0]} alt={p.name} loading="lazy" /> : <span>🛒</span>}
        {p.promo_percent > 0 && <em className="promo">-{p.promo_percent}%</em>}
      </Link>
      <h4>{p.name}</h4>
      <p className="price">
        {fmt(p.final_price_pi)} <small>/ {p.unit}</small>
        {p.promo_percent > 0 && <s>{fmt(p.price_pi)}</s>}
      </p>
      <button className="btn sm" disabled={p.stock <= 0} onClick={() => addToCart(p, Number(p.min_qty) || 1)}>
        {p.stock > 0 ? 'Ajouter' : 'Épuisé'}
      </button>
    </div>
  );
}
