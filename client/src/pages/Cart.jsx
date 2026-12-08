import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { payOrder } from '../pi.js';
import { useApp } from '../store.jsx';
import { fmt } from '../constants.js';

const DELIVERY_FEE_HINT = 'Les frais exacts sont confirmés par le serveur avant le paiement.';

export default function Cart() {
  const { cart, setQty, clearCart, user, login, notify } = useApp();
  const nav = useNavigate();
  const [mode, setMode] = useState('livraison');
  const [addr, setAddr] = useState({ name: '', phone: '', city: '', neighborhood: '', details: '' });
  const [quote, setQuote] = useState(null); // commande créée côté serveur, montants officiels
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const set = (k) => (e) => setAddr({ ...addr, [k]: e.target.value });

  if (!cart.length && !quote) return (
    <div className="empty"><span>🛒</span><p>Votre panier est vide.</p><button className="btn" onClick={() => nav('/categories')}>Découvrir les produits</button></div>
  );

  const errMsg = (e) => ({
    stock_insuffisant: `Stock insuffisant pour « ${e.data?.product || 'un produit'} ».`,
    quantite_minimale: `Quantité minimale non atteinte pour « ${e.data?.product || 'un produit'} ».`,
    adresse_requise: 'Renseignez au minimum votre ville et votre téléphone.'
  }[e.message] || 'Impossible de valider la commande. Réessayez.');

  // Étape 1 : le serveur vérifie prix/stock et fixe le montant final
  const validate = async () => {
    setError('');
    if (!user) return login();
    setBusy(true);
    try {
      const q = await api('/orders', { method: 'POST', body: {
        items: cart.map((i) => ({ productId: i.id, quantity: i.qty })),
        deliveryMode: mode,
        address: mode === 'livraison' ? addr : undefined
      } });
      setQuote(q);
    } catch (e) { setError(errMsg(e)); }
    setBusy(false);
  };

  // Étape 2 : paiement réel via Pi SDK. La commande n'est « payée » que quand le serveur l'a vérifié.
  const pay = () => {
    setBusy(true); setError('');
    payOrder(quote, {
      onDone: () => { clearCart(); setBusy(false); notify(`Commande ${quote.number} payée`); nav('/commandes'); },
      onCancel: () => { setBusy(false); setQuote(null); notify('Paiement annulé'); },
      onError: () => { setBusy(false); setError('Le paiement a échoué. Vous pouvez réessayer.'); }
    });
  };

  if (quote) return (
    <div className="detail">
      <h2>Récapitulatif {quote.number}</h2>
      <div className="sum"><span>Sous-total</span><b>{fmt(quote.subtotal_pi)}</b></div>
      <div className="sum"><span>Livraison</span><b>{fmt(quote.delivery_fee_pi)}</b></div>
      <div className="sum total"><span>Total à payer</span><b>{fmt(quote.total_pi)}</b></div>
      {error && <p className="notice">{error}</p>}
      <button className="btn full" disabled={busy} onClick={pay}>{busy ? 'Paiement en cours…' : 'PAYER EN PI'}</button>
      <button className="btn ghost full" disabled={busy} onClick={() => { api('/payments/cancel', { method: 'POST', body: { orderId: quote.id } }).catch(() => {}); setQuote(null); }}>Modifier ma commande</button>
    </div>
  );

  return (
    <>
      <h2>Mon panier</h2>
      {cart.map((i) => (
        <div className="line" key={i.id}>
          <div className="lt">{i.image ? <img src={i.image} alt="" /> : '🛒'}</div>
          <div className="li">
            <b>{i.name}</b>
            <small>{fmt(i.price)} / {i.unit}</small>
            <div className="qty sm">
              <button onClick={() => setQty(i.id, +(i.qty - (Number(i.step) || 1)).toFixed(3))} aria-label="Diminuer">−</button>
              <span>{i.qty} {i.unit}</span>
              <button onClick={() => setQty(i.id, +(i.qty + (Number(i.step) || 1)).toFixed(3))} aria-label="Augmenter">+</button>
            </div>
          </div>
          <div className="lp">{fmt(i.price * i.qty)}<button className="x" onClick={() => setQty(i.id, 0)} aria-label="Supprimer">✕</button></div>
        </div>
      ))}

      <h3>Mode de réception</h3>
      <div className="chips">
        <button className={mode === 'livraison' ? 'on' : ''} onClick={() => setMode('livraison')}>🚚 Livraison</button>
        <button className={mode === 'retrait' ? 'on' : ''} onClick={() => setMode('retrait')}>🏪 Retrait</button>
      </div>
      {mode === 'livraison' && (
        <div className="form">
          <input placeholder="Nom complet" value={addr.name} onChange={set('name')} />
          <input placeholder="Téléphone *" inputMode="tel" value={addr.phone} onChange={set('phone')} />
          <input placeholder="Ville *" value={addr.city} onChange={set('city')} />
          <input placeholder="Quartier" value={addr.neighborhood} onChange={set('neighborhood')} />
          <textarea placeholder="Indications de livraison" value={addr.details} onChange={set('details')} />
        </div>
      )}
      <div className="sum"><span>Sous-total</span><b>{fmt(subtotal)}</b></div>
      <p className="muted">{mode === 'livraison' ? DELIVERY_FEE_HINT : 'Retrait gratuit chez le vendeur.'}</p>
      {error && <p className="notice">{error}</p>}
      <button className="btn full" disabled={busy} onClick={validate}>{user ? 'Valider la commande' : 'Se connecter avec Pi pour commander'}</button>
    </>
  );
}
