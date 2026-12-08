import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import ImagePicker from './ImagePicker.jsx';
import { UNITS, UNIT_LABEL, SALE_MODES, fmt, fmtQty } from '../constants.js';

const DEFAULTS = { kg: [0.25, 0.25], g: [100, 50], litre: [0.5, 0.5] };
const EMPTY = {
  name: '', description: '', price_pi: '', unit: 'kg', sale_mode: 'kilogramme', pricing_mode: 'fixe', reference_weight_g: '',
  stock: '', min_qty: 0.25, step_qty: 0.25, origin: '', category_id: '', image_url: '', is_wholesale: false, available: true, price_valid_until: ''
};
const EMPTY_PACK = { label: '', reference_weight_g: '', base_qty: '', price_pi: '', image_url: '' };

// Conditionnements courants selon l'unité de stock
const presets = (unit) =>
  unit === 'kg' ? [['250 g', 0.25], ['500 g', 0.5], ['1 kg', 1], ['2 kg', 2], ['5 kg', 5]]
  : unit === 'g' ? [['250 g', 250], ['500 g', 500], ['1 kg', 1000], ['2 kg', 2000], ['5 kg', 5000]]
  : unit === 'litre' ? [['0,5 litre', 0.5], ['1 litre', 1], ['5 litres', 5]] : [];

const toIso = (d) => (d ? new Date(d + 'T23:59:59').toISOString() : null);
const toDate = (iso) => (iso ? iso.slice(0, 10) : '');

function PackForm({ unit, onAdd }) {
  const [k, setK] = useState(EMPTY_PACK);
  const set = (f) => (e) => setK({ ...k, [f]: e.target.value });
  const weightUnit = unit === 'kg' || unit === 'g';
  return (
    <div className="subform">
      {presets(unit).length > 0 && (
        <div className="chips">{presets(unit).map(([l, q]) => <button type="button" key={l} onClick={() => setK({ ...k, label: l, base_qty: q, reference_weight_g: '' })}>{l}</button>)}</div>
      )}
      <input placeholder="Nom (ex. 500 g, Petit tas, Botte)" value={k.label} onChange={set('label')} />
      <input placeholder="Poids de référence (g)" type="number" min="0" value={k.reference_weight_g} onChange={set('reference_weight_g')} />
      <input placeholder={weightUnit && k.reference_weight_g ? 'Quantité en stock : calculée depuis le poids' : `Quantité retirée du stock (en ${UNIT_LABEL[unit]})`} type="number" min="0" step="0.001" value={k.base_qty} onChange={set('base_qty')} />
      <input placeholder="Prix en π (vide = calcul automatique)" type="number" min="0" step="0.0001" value={k.price_pi} onChange={set('price_pi')} />
      <ImagePicker label="Photo de ce conditionnement" value={k.image_url} onChange={(u) => setK({ ...k, image_url: u })} />
      <button type="button" className="btn sm" onClick={() => { if (!k.label.trim()) return; onAdd(k); setK(EMPTY_PACK); }}>Ajouter ce conditionnement</button>
    </div>
  );
}

function History({ productId }) {
  const [rows, setRows] = useState(null);
  const load = () => api(`/seller/products/${productId}/price-history`).then(setRows).catch(() => setRows([]));
  if (rows === null) return <button className="btn sm ghost" onClick={load}>Historique des prix</button>;
  return (
    <div className="hist">
      {rows.map((h) => (
        <div key={h.id}><small>{new Date(h.created_at).toLocaleString('fr-FR')}</small><span>{h.product_packagings?.label || 'Prix unitaire'}</span><b>{fmt(h.price_pi)}</b><small>{h.reason}</small></div>
      ))}
      {!rows.length && <small className="muted">Aucun historique.</small>}
    </div>
  );
}

function Manage({ p, reload }) {
  const { notify } = useApp();
  const [price, setPrice] = useState(p.price_pi);
  const [until, setUntil] = useState(toDate(p.price_valid_until));
  const [stock, setStock] = useState(p.inventory?.stock ?? 0);
  const [adding, setAdding] = useState(false);
  const run = async (fn, ok) => { try { await fn(); notify(ok); reload(); } catch (e) { notify('Action impossible'); } };
  const packs = (p.product_packagings || []).filter((k) => k.active);

  return (
    <div className="manage">
      <div className="two">
        <label>Prix {UNIT_LABEL[p.unit]}<input type="number" min="0" step="0.0001" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label>Valable jusqu'au<input type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
      </div>
      <button className="btn sm" onClick={() => run(() => api('/seller/products/' + p.id, { method: 'PATCH', body: { price_pi: Number(price), price_valid_until: toIso(until), reason: 'modification du prix' } }), 'Prix enregistré')}>Enregistrer le prix</button>
      <div className="two">
        <label>Stock ({UNIT_LABEL[p.unit]})<input type="number" min="0" step="0.001" value={stock} onChange={(e) => setStock(e.target.value)} /></label>
        <button className="btn sm ghost" onClick={() => run(() => api('/seller/products/' + p.id, { method: 'PATCH', body: { stock: Number(stock) } }), 'Stock mis à jour')}>Mettre à jour</button>
      </div>
      <label className="chk"><input type="checkbox" checked={p.available} onChange={(e) => run(() => api('/seller/products/' + p.id, { method: 'PATCH', body: { available: e.target.checked } }), 'Disponibilité modifiée')} /> Disponible à la vente</label>

      {p.pricing_mode === 'fixe' && (
        <>
          <h4>Conditionnements</h4>
          {packs.map((k) => (
            <div className="line" key={k.id}>
              <div className="lt">{k.image_url ? <img src={k.image_url} alt="" /> : '📦'}</div>
              <div className="li"><b>{k.label}</b><small>{k.reference_weight_g ? `≈ ${k.reference_weight_g} g · ` : ''}retire {fmtQty(k.base_qty, p.unit)} du stock</small></div>
              <div className="lp">
                <span>{fmt(k.price_pi ?? p.price_pi * k.base_qty)}</span>
                <button className="x" onClick={() => { const v = prompt('Nouveau prix en π (vide = calcul automatique)', k.price_pi ?? ''); if (v !== null) run(() => api('/seller/packagings/' + k.id, { method: 'PATCH', body: { price_pi: v === '' ? null : Number(v) } }), 'Prix enregistré'); }}>Prix</button>
                <button className="x" onClick={() => run(() => api('/seller/packagings/' + k.id, { method: 'DELETE' }), 'Conditionnement retiré')}>Retirer</button>
              </div>
            </div>
          ))}
          {adding ? <PackForm unit={p.unit} onAdd={(k) => run(() => api(`/seller/products/${p.id}/packagings`, { method: 'POST', body: k }), 'Conditionnement ajouté').then(() => setAdding(false))} />
            : <button className="btn sm ghost" onClick={() => setAdding(true)}>+ Ajouter un conditionnement</button>}
        </>
      )}
      <History productId={p.id} />
    </div>
  );
}

export default function SellerCatalog({ products, cats, reload }) {
  const { notify } = useApp();
  const [form, setForm] = useState(EMPTY);
  const [packs, setPacks] = useState([]);
  const [open, setOpen] = useState(null);
  const [pct, setPct] = useState('');

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const setUnit = (e) => {
    const unit = e.target.value;
    const [min, step] = DEFAULTS[unit] || [1, 1];
    setForm({ ...form, unit, min_qty: min, step_qty: step });
  };

  const add = async (e) => {
    e.preventDefault();
    try {
      await api('/seller/products', { method: 'POST', body: { ...form, price_valid_until: toIso(form.price_valid_until), packagings: form.pricing_mode === 'fixe' ? packs : [] } });
      notify('Produit publié'); setForm(EMPTY); setPacks([]); reload();
    } catch { notify('Vérifiez les champs du produit'); }
  };
  const adjust = async () => {
    const v = Number(pct);
    if (!v) return;
    if (!confirm(`Appliquer ${v > 0 ? '+' : ''}${v} % à tous vos prix ?`)) return;
    try { const r = await api('/seller/prices/adjust', { method: 'POST', body: { percent: v } }); notify(`${r.updated} produit(s) actualisé(s)`); setPct(''); reload(); }
    catch { notify('Action impossible'); }
  };

  return (
    <>
      <h3>Ajouter un produit</h3>
      <form className="form" onSubmit={add}>
        <input placeholder="Nom du produit *" value={form.name} onChange={set('name')} required />
        <select value={form.category_id} onChange={set('category_id')}><option value="">Catégorie</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <ImagePicker value={form.image_url} onChange={(u) => setForm({ ...form, image_url: u })} label="Photographie du produit" />
        <label>Mode de vente<select value={form.sale_mode} onChange={set('sale_mode')}>{Object.entries(SALE_MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Unité de mesure (stock et prix)<select value={form.unit} onChange={setUnit}>{UNITS.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}</select></label>
        <label>Prix en π, par {UNIT_LABEL[form.unit]} *<input type="number" step="0.0001" min="0" value={form.price_pi} onChange={set('price_pi')} required /></label>
        <label>Poids de référence (g), facultatif<input type="number" min="0" value={form.reference_weight_g} onChange={set('reference_weight_g')} /></label>
        <label>Type de prix
          <select value={form.pricing_mode} onChange={set('pricing_mode')}>
            <option value="fixe">Prix fixe (quantités ou conditionnements prêts)</option>
            <option value="poids_variable">Poids variable (je pèse, le client valide le montant)</option>
          </select>
        </label>
        <label>Stock ({UNIT_LABEL[form.unit]})<input type="number" min="0" step="0.001" value={form.stock} onChange={set('stock')} /></label>
        <div className="two">
          <label>Quantité minimale<input type="number" min="0" step="0.001" value={form.min_qty} onChange={set('min_qty')} /></label>
          <label>Pas<input type="number" min="0" step="0.001" value={form.step_qty} onChange={set('step_qty')} /></label>
        </div>
        <label>Prix valable jusqu'au (facultatif)<input type="date" value={form.price_valid_until} onChange={set('price_valid_until')} /></label>
        <textarea placeholder="Description" value={form.description} onChange={set('description')} />
        <input placeholder="Provenance (facultatif)" value={form.origin} onChange={set('origin')} />
        <label className="chk"><input type="checkbox" checked={form.available} onChange={set('available')} /> Disponible à la vente</label>
        <label className="chk"><input type="checkbox" checked={form.is_wholesale} onChange={set('is_wholesale')} /> Vente en gros</label>

        {form.pricing_mode === 'fixe' && (
          <>
            <h4>Conditionnements disponibles</h4>
            <p className="muted">Ex. 250 g, 500 g, 1 kg pour des tomates ; Petit, Moyen, Grand tas pour du gombo. Sans prix saisi, le montant est calculé automatiquement (prix × quantité).</p>
            {packs.map((k, i) => (
              <div className="line" key={i}>
                <div className="lt">{k.image_url ? <img src={k.image_url} alt="" /> : '📦'}</div>
                <div className="li"><b>{k.label}</b><small>{k.price_pi ? fmt(k.price_pi) : 'prix calculé'}</small></div>
                <button type="button" className="x" onClick={() => setPacks(packs.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            <PackForm unit={form.unit} onAdd={(k) => setPacks([...packs, k])} />
          </>
        )}
        <button className="btn full">Publier</button>
      </form>

      <h3>Mes produits</h3>
      <div className="two">
        <input type="number" placeholder="Ajuster tous les prix de ± %" value={pct} onChange={(e) => setPct(e.target.value)} />
        <button className="btn sm ghost" onClick={adjust}>Actualiser les prix</button>
      </div>
      {products.map((p) => (
        <div key={p.id}>
          <div className="line">
            <div className="lt">{p.product_images?.[0] ? <img src={p.product_images[0].url} alt="" /> : '🛒'}</div>
            <div className="li"><b>{p.name}</b><small>{fmt(p.price_pi)} / {UNIT_LABEL[p.unit]} · stock {fmtQty(p.inventory?.stock ?? 0, p.unit)}{!p.active && ' · masqué'}{!p.available && ' · indisponible'}{p.pricing_mode === 'poids_variable' && ' · au poids'}</small></div>
            <div className="lp">
              <button className="btn sm ghost" onClick={() => setOpen(open === p.id ? null : p.id)}>{open === p.id ? 'Fermer' : 'Gérer'}</button>
              <button className="btn sm ghost" onClick={async () => { await api('/seller/products/' + p.id, { method: 'PATCH', body: { active: !p.active } }); reload(); }}>{p.active ? 'Masquer' : 'Publier'}</button>
            </div>
          </div>
          {open === p.id && <Manage p={p} reload={reload} />}
        </div>
      ))}
    </>
  );
}
