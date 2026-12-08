import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { fmt, fmtQty, fmtWeightG, cartItem, PRICE_PER, SALE_MODES, UNIT_LABEL } from '../constants.js';

export default function Product() {
  const { id } = useParams();
  const { addToCart, user, notify } = useApp();
  const nav = useNavigate();
  const [p, setP] = useState(null);
  const [packId, setPackId] = useState(null);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    api('/products/' + id).then((d) => {
      setP(d);
      const variable = d.pricing_mode === 'poids_variable';
      const first = !variable && d.packagings.find((k) => k.in_stock >= 1 && !k.expired);
      setPackId(first ? first.id : null);
      setQty(first ? 1 : Number(d.min_qty) || 1);
    }).catch(() => nav('/'));
  }, [id]);
  if (!p) return <p className="muted">Chargement…</p>;

  const variable = p.pricing_mode === 'poids_variable';
  const packs = variable ? [] : p.packagings;
  const pack = packs.find((k) => k.id === packId) || null;
  const step = pack ? 1 : Number(p.step_qty) || 1;
  const min = pack ? 1 : Number(p.min_qty) || step;
  const maxQty = pack ? pack.in_stock : p.stock;
  const unitPrice = pack ? pack.final_price_pi : p.final_price_pi;
  const total = unitPrice * qty;
  const buyable = p.purchasable && p.stock > 0 && qty >= min && qty <= maxQty && !(pack && pack.expired);
  const quick = !pack && p.unit === 'kg' ? [0.25, 0.5, 1, 2, 5] : [];

  const choose = (k) => { setPackId(k.id); setQty(1); };
  const fav = async () => {
    if (!user) return notify('Connectez-vous avec Pi');
    const r = await api('/favorites/' + p.id, { method: 'POST' });
    notify(r.favorite ? 'Ajouté aux favoris' : 'Retiré des favoris');
  };
  const heroSrc = pack?.image || p.images?.[0];

  return (
    <div className="detail">
      <div className="hero">{heroSrc ? <img src={heroSrc} alt={p.name} /> : <span>🛒</span>}</div>
      <p className="muted note">Photo illustrative du produit, non contractuelle sur la quantité ou le nombre de pièces.</p>
      <h2>{p.name}</h2>
      <p>
        <span className={`badge-st ${p.purchasable && p.stock > 0 ? 'ok' : 'ko'}`}>{!p.purchasable ? 'Indisponible' : p.stock > 0 ? 'Disponible' : 'Épuisé'}</span>{' '}
        <span className="badge-st">{SALE_MODES[p.sale_mode] || p.sale_mode}</span>
      </p>
      <p className="price big">
        Prix {PRICE_PER[p.unit] || `/ ${p.unit}`} : {fmt(p.final_price_pi)}
        {p.promo_percent > 0 && <s>{fmt(p.price_pi)}</s>}
      </p>
      <p className="muted">
        {p.stock > 0 ? `En stock : ${fmtQty(p.stock, p.unit)}` : 'Épuisé'}{p.origin && ` · Provenance : ${p.origin}`}
        {p.price_valid_until && !p.price_expired && ` · Prix valable jusqu'au ${new Date(p.price_valid_until).toLocaleDateString('fr-FR')}`}
      </p>
      {p.price_expired && <p className="notice">Le prix de ce produit doit être actualisé par le vendeur.</p>}
      {p.description && <p>{p.description}</p>}

      {variable && <p className="notice">Produit vendu au poids exact : envoyez votre demande de quantité. Le vendeur pèse, puis vous propose le montant définitif. Vous payez en Pi seulement après l'avoir accepté.</p>}

      {packs.length > 0 && (
        <>
          <h3>Choisissez votre quantité</h3>
          <div className="packs" role="radiogroup">
            {packs.map((k) => {
              const off = k.in_stock < 1 || k.expired;
              return (
                <label key={k.id} className={`pack ${packId === k.id ? 'on' : ''} ${off ? 'off' : ''}`}>
                  <input type="radio" name="pack" checked={packId === k.id} disabled={off} onChange={() => choose(k)} />
                  <span className="pl">
                    <b>{k.label}</b>
                    {k.reference_weight_g && <small>≈ {fmtWeightG(k.reference_weight_g)}</small>}
                    {off && <small>{k.expired ? 'Prix à actualiser' : 'Épuisé'}</small>}
                  </span>
                  <b className="pp">{fmt(k.final_price_pi)}</b>
                </label>
              );
            })}
          </div>
        </>
      )}

      {quick.length > 0 && (
        <div className="chips">
          {quick.map((x) => <button key={x} className={qty === x ? 'on' : ''} onClick={() => setQty(x)}>{fmtQty(x, 'kg')}</button>)}
        </div>
      )}
      <div className="qty">
        <button onClick={() => setQty(Math.max(min, +(qty - step).toFixed(3)))} aria-label="Diminuer">−</button>
        <input type="number" value={qty} step={step} min={min} onChange={(e) => setQty(Number(e.target.value))} aria-label="Quantité" />
        <button onClick={() => setQty(+(qty + step).toFixed(3))} aria-label="Augmenter">+</button>
        <span className="muted">{pack ? (qty > 1 ? 'conditionnements' : 'conditionnement') : UNIT_LABEL[p.unit] || p.unit}</span>
      </div>

      <div className="sum total">
        <span>{variable ? 'Estimation indicative' : 'Montant'}</span>
        <b>{fmt(total)}</b>
      </div>
      {variable && <p className="muted">Estimation non contractuelle : le montant définitif dépend du poids réel pesé par le vendeur.</p>}
      {!variable && qty > maxQty && p.stock > 0 && <p className="notice">Quantité supérieure au stock disponible.</p>}

      <button className="btn full" disabled={!buyable} onClick={() => addToCart(cartItem(p, pack, qty))}>
        {variable ? 'Ajouter à ma demande' : 'Ajouter au panier'} · {fmt(total)}
      </button>
      <button className="btn ghost full" onClick={fav}>♡ Favori</button>
      <h3>Avis clients</h3>
      {p.reviews.length ? p.reviews.map((r, i) => <p key={i}>{'★'.repeat(r.rating)} {r.comment}</p>) : <p className="muted">Pas encore d'avis.</p>}
    </div>
  );
}
