import { Link } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { fmt, cartItem, UNIT_LABEL } from '../constants.js';

export default function ProductCard({ p }) {
  const { addToCart } = useApp();
  const needsChoice = p.packagings?.length > 0 || p.pricing_mode === 'poids_variable';
  const ok = p.stock > 0 && p.purchasable !== false;
  return (
    <div className="card">
      <Link to={`/produit/${p.id}`} className="thumb">
        {p.images?.[0] ? <img src={p.images[0]} alt={p.name} loading="lazy" /> : <span>🛒</span>}
        {p.promo_percent > 0 && <em className="promo">-{p.promo_percent}%</em>}
      </Link>
      <h4>{p.name}</h4>
      <p className="price">
        {fmt(p.final_price_pi)} <small>/ {UNIT_LABEL[p.unit] || p.unit}</small>
        {p.promo_percent > 0 && <s>{fmt(p.price_pi)}</s>}
      </p>
      {!ok ? <button className="btn sm" disabled>{p.stock > 0 ? 'Indisponible' : 'Épuisé'}</button>
        : needsChoice ? <Link className="btn sm tl" to={`/produit/${p.id}`}>Choisir</Link>
        : <button className="btn sm" onClick={() => addToCart(cartItem(p, null, Number(p.min_qty) || 1))}>Ajouter</button>}
    </div>
  );
}
