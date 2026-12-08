// Calculs de prix et de stock du module vivriers. Fonctions pures : aucune dépendance base de données.
// Le serveur est seul juge des montants ; le navigateur ne fait qu'afficher.

export const round7 = (n) => Math.round(n * 1e7) / 1e7;

export const SALE_MODES = ['kilogramme', 'gramme', 'litre', 'piece', 'botte', 'tas', 'sachet', 'filet', 'panier', 'sac', 'carton', 'caisse', 'lot'];
export const UNITS = ['kg', 'g', 'litre', 'piece', 'botte', 'tas', 'sachet', 'filet', 'panier', 'sac', 'carton', 'caisse', 'lot'];
export const PRICING_MODES = ['fixe', 'poids_variable'];

const FACTORS = { g: ['poids', 1], kg: ['poids', 1000], ml: ['volume', 1], litre: ['volume', 1000] };

// Conversion g <-> kg et ml <-> litre ; toute autre unité n'est convertible qu'en elle-même.
export function convertQty(qty, from, to) {
  if (from === to) return Number(qty);
  const a = FACTORS[from];
  const b = FACTORS[to];
  if (!a || !b || a[0] !== b[0]) throw new Error('conversion_impossible');
  return (Number(qty) * a[1]) / b[1];
}

// Prix unitaire x quantité = montant. qtyUnit/priceUnit permettent ex. 500 g à 4 π/kg = 2 π.
export function amount(unitPrice, qty, qtyUnit, priceUnit) {
  return round7(Number(unitPrice) * convertQty(qty, qtyUnit || priceUnit, priceUnit));
}

// Quantité de stock consommée par UN conditionnement, dans l'unité du produit.
export function packagingBaseQty(unit, { base_qty, reference_weight_g }) {
  if (Number(base_qty) > 0) return Number(base_qty);
  if (Number(reference_weight_g) > 0 && (unit === 'kg' || unit === 'g')) {
    return convertQty(reference_weight_g, 'g', unit);
  }
  return null;
}

// Prix d'un conditionnement : prix explicite, sinon prix unitaire x quantité consommée.
export function packagingPrice(product, pack) {
  if (pack.price_pi != null && Number(pack.price_pi) > 0) return round7(Number(pack.price_pi));
  return round7(Number(product.price_pi) * Number(pack.base_qty));
}

export const priceExpired = (validUntil, now = new Date()) => !!validUntil && new Date(validUntil) < now;

const near = (x) => Math.abs(x - Math.round(x)) < 1e-6;

// Quantité libre (sans conditionnement) : minimum et pas respectés.
export function checkFreeQty(product, qty) {
  const q = Number(qty);
  const min = Number(product.min_qty) || 0;
  const step = Number(product.step_qty) || 0;
  if (!(q > 0) || q < min) return 'quantite_minimale';
  if (step > 0 && !near(q / step)) return 'quantite_invalide';
  return null;
}

// Nombre de conditionnements : entier de 1 à 99.
export const checkPackCount = (n) => (Number.isInteger(Number(n)) && Number(n) >= 1 && Number(n) <= 99 ? null : 'quantite_invalide');

/**
 * Ligne de commande calculée côté serveur.
 * - pack : conditionnement choisi (quantity = nombre de conditionnements)
 * - sinon quantité libre dans l'unité du produit
 * - poids variable : montant non définitif (weigh_status = 'a_peser'), stock réservé sur la quantité demandée
 */
export function buildLine(product, pack, quantity, promoPercent = 0) {
  const k = 1 - Number(promoPercent || 0) / 100;
  const variable = product.pricing_mode === 'poids_variable';
  if (variable && pack) return { error: 'conditionnement_interdit' };

  if (pack) {
    const err = checkPackCount(quantity);
    if (err) return { error: err };
    const base = Number(pack.base_qty);
    const unit = round7(packagingPrice(product, pack) * k);
    const qty = Number(quantity);
    return {
      unit_price: unit, quantity: qty, total: round7(unit * qty), stock_qty: round7(base * qty),
      weigh_status: 'fixe', packaging_label: pack.label, reference_weight_g: pack.reference_weight_g ?? null
    };
  }
  const err = checkFreeQty(product, quantity);
  if (err) return { error: err };
  const unit = round7(Number(product.price_pi) * k);
  const qty = Number(quantity);
  return {
    unit_price: unit, quantity: qty, total: variable ? 0 : round7(unit * qty), stock_qty: qty,
    weigh_status: variable ? 'a_peser' : 'fixe', requested_qty: variable ? qty : null,
    packaging_label: null, reference_weight_g: null
  };
}

// Pesée : le vendeur donne le poids exact (en g, kg, ml ou litre) ; montant final = prix unitaire x poids converti.
export function weighLine(item, weight, weightUnit) {
  const w = Number(weight);
  if (!(w > 0)) return { error: 'poids_invalide' };
  let qty;
  try { qty = convertQty(w, weightUnit || item.unit, item.unit); } catch { return { error: 'unite_incompatible' }; }
  qty = Math.round(qty * 1000) / 1000;
  if (!(qty > 0)) return { error: 'poids_invalide' };
  return { qty, total: round7(Number(item.unit_price_pi) * qty) };
}
