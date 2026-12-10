import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { payOrder } from '../pi.js';
import { useApp } from '../store.jsx';
import { fmt, fmtQty } from '../constants.js';
import AddressForm, { EMPTY_ADDR, checkAddress } from '../components/AddressForm.jsx';

const DELIVERY_FEE_HINT = 'Les frais exacts sont confirmés par le serveur avant le paiement.';

export default function Cart() {
  const { cart, setQty, clearCart, user, login, notify } = useApp();
  const nav = useNavigate();
  const [mode, setMode] = useState('livraison');
  const [addr, setAddr] = useState(() => { try { return { ...EMPTY_ADDR, ...JSON.parse(localStorage.getItem('hm_addr') || '{}') }; } catch { return EMPTY_ADDR; } });
  const [aerr, setAerr] = useState({});
  useEffect(() => { try { localStorage.setItem('hm_addr', JSON.stringify(addr)); } catch { /* stockage indisponible */ } }, [addr]);
  const [quote, setQuote] = useState(null); // commande créée côté serveur, montants officiels
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const subtotal = cart.filter((i) => !i.variable).reduce((s, i) => s + i.price * i.qty, 0);
  const hasVariable = cart.some((i) => i.variable);

  if (!cart.length && !quote) return (
    <div className="empty"><span>🛒</span><p>Votre panier est vide.</p><button className="btn" onClick={() => nav('/categories')}>Découvrir les produits</button></div>
  );

  const errMsg = (e) => ({
    stock_insuffisant: `Stock insuffisant pour « ${e.data?.product || 'un produit'} ».`,
    quantite_minimale: `Quantité minimale non atteinte pour « ${e.data?.product || 'un produit'} ».`,
    quantite_invalide: `Quantité invalide pour « ${e.data?.product || 'un produit'} ».`,
    produit_indisponible: `« ${e.data?.product || 'Un produit'} » n'est plus disponible.`,
    prix_expire: `Le prix de « ${e.data?.product || 'un produit'} » doit être actualisé par le vendeur.`,
    conditionnement_invalide: `Conditionnement indisponible pour « ${e.data?.product || 'un produit'} ».`,
    adresse_requise: 'Renseignez votre adresse de livraison.',
    adresse_nom: 'Indiquez votre nom complet.', adresse_telephone: 'Numéro de téléphone béninois invalide.',
    adresse_departement: 'Choisissez un département.', adresse_commune: 'Choisissez une commune du département.',
    adresse_quartier: 'Indiquez votre quartier ou village.', adresse_repere: 'Indiquez un point de repère.'
  }[e.message] || 'Impossible de valider la commande. Réessayez.');

  // Étape 1 : le serveur vérifie prix/stock et fixe le montant final
  const validate = async () => {
    setError('');
    if (!user) return login();
    if (mode === 'livraison') {
      const e = checkAddress(addr);
      setAerr(e);
      if (Object.keys(e).length) { setError('Complétez les informations de livraison (champs en rouge).'); return; }
    }
    setBusy(true);
    try {
      const q = await api('/orders', { method: 'POST', body: {
        items: cart.map((i) => ({ productId: i.id, packagingId: i.packagingId || undefined, quantity: i.qty })),
        deliveryMode: mode,
        address: mode === 'livraison' ? addr : undefined
      } });
      if (q.requires_weighing) {
        clearCart();
        notify('Demande envoyée au vendeur pour pesée');
        nav('/commandes');
      } else setQuote(q);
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
      {busy && <p className="notice">Ouverture du paiement Pi… quelques secondes, ne quittez pas cette page.</p>}
      <button className="btn full" disabled={busy} onClick={pay}>{busy ? 'Ouverture de Pi…' : 'PAYER EN PI'}</button>
      <button className="btn ghost full" disabled={busy} onClick={() => { api('/payments/cancel', { method: 'POST', body: { orderId: quote.id } }).catch(() => {}); setQuote(null); }}>Modifier ma commande</button>
    </div>
  );

  return (
    <>
      <h2>Mon panier</h2>
      {cart.map((i) => (
        <div className="line" key={i.key}>
          <div className="lt">{i.image ? <img src={i.image} alt="" /> : '🛒'}</div>
          <div className="li">
            <b>{i.name}{i.label && ` — ${i.label}`}</b>
            <small>{fmt(i.price)} / {i.pack ? 'conditionnement' : i.unit}{i.variable && ' · prix au poids, montant final après pesée'}</small>
            <div className="qty sm">
              <button onClick={() => setQty(i.key, +(i.qty - (Number(i.step) || 1)).toFixed(3))} aria-label="Diminuer">−</button>
              <span>{i.pack ? `${i.qty} ×` : fmtQty(i.qty, i.unit)}</span>
              <button onClick={() => setQty(i.key, +(i.qty + (Number(i.step) || 1)).toFixed(3))} aria-label="Augmenter">+</button>
            </div>
          </div>
          <div className="lp">{i.variable ? 'à peser' : fmt(i.price * i.qty)}<button className="x" onClick={() => setQty(i.key, 0)} aria-label="Supprimer">✕</button></div>
        </div>
      ))}

      <h3>Mode de réception</h3>
      <div className="chips">
        <button className={mode === 'livraison' ? 'on' : ''} onClick={() => setMode('livraison')}>🚚 Livraison</button>
        <button className={mode === 'retrait' ? 'on' : ''} onClick={() => setMode('retrait')}>🏪 Retrait</button>
      </div>
      {mode === 'livraison' && <AddressForm value={addr} onChange={(v) => { setAddr(v); setAerr({}); }} errors={aerr} />}
      <div className="sum"><span>{hasVariable ? 'Sous-total (hors produits à peser)' : 'Sous-total'}</span><b>{fmt(subtotal)}</b></div>
      {hasVariable && <p className="notice">Votre panier contient des produits à poids variable : vous envoyez une demande, le vendeur pèse et vous propose le montant définitif. Aucun paiement n'est demandé avant votre accord.</p>}
      <p className="muted">{mode === 'livraison' ? DELIVERY_FEE_HINT : 'Retrait gratuit chez le vendeur.'}</p>
      {error && <p className="notice">{error}</p>}
      <button className="btn full" disabled={busy} onClick={validate}>{user ? (hasVariable ? 'Envoyer ma demande au vendeur' : 'Valider la commande') : 'Se connecter avec Pi pour commander'}</button>
    </>
  );
}
