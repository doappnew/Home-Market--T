import express, { Router } from 'express';
import crypto from 'node:crypto';
import { db, requireAuth, requireRole, round7, notify, adminIds } from './lib.js';
import { SALE_MODES, UNITS, PRICING_MODES, packagingBaseQty, weighLine } from './pricing.js';

const r = Router();
r.use(requireAuth);

const slugify = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const STATUS_FR = { acceptee: 'acceptée par le vendeur', en_preparation: 'en préparation', en_livraison: 'en cours de livraison', livree: 'livrée' };
const ORDER_FLOW = {
  payee: ['acceptee'],
  acceptee: ['en_preparation'],
  en_preparation: ['en_livraison'],
  en_livraison: ['livree']
};

/* ============ VENDEUR ============ */
r.post('/seller/apply', async (req, res) => {
  const { shopName, description, city } = req.body || {};
  if (!shopName) return res.status(400).json({ error: 'nom_requis' });
  const { data: ex } = await db.from('sellers').select('id').eq('user_id', req.user.id).maybeSingle();
  if (ex) return res.status(409).json({ error: 'deja_inscrit' });
  await db.from('sellers').insert({ user_id: req.user.id, shop_name: shopName, description, city });
  adminIds().then((ids) => notify(ids, 'Nouvelle demande vendeur', `${shopName} souhaite devenir vendeur.`, '/admin'));
  res.json({ ok: true, status: 'en_attente' });
});

async function mySeller(req, res, next) {
  if (req.user.role === 'admin') { req.isAdmin = true; req.seller = { id: null, status: 'valide', shop_name: 'Home Market' }; return next(); }
  const { data: s } = await db.from('sellers').select('*').eq('user_id', req.user.id).maybeSingle();
  if (!s) return res.status(403).json({ error: 'pas_vendeur' });
  req.seller = s;
  next();
}
const validSeller = (req, res, next) =>
  req.seller.status === 'valide' ? next() : res.status(403).json({ error: 'vendeur_non_valide' });

r.get('/seller/me', mySeller, (req, res) => res.json(req.seller));

const num = (v) => (v === '' || v == null ? null : Number(v));

async function logPrice({ productId, packagingId = null, price, validUntil = null, reason, userId }) {
  await db.from('price_history').insert({
    product_id: productId, packaging_id: packagingId, price_pi: price,
    valid_until: validUntil || null, reason: reason || null, changed_by: userId
  });
}

// Valide et normalise les champs d'un produit vivrier. Renvoie { error } ou { patch }.
function cleanProduct(b, partial) {
  const p = {};
  const set = (k, v) => { if (v !== undefined) p[k] = v; };
  if (!partial || b.name !== undefined) { if (!String(b.name || '').trim()) return { error: 'nom_requis' }; set('name', String(b.name).trim().slice(0, 120)); }
  if (!partial || b.price_pi !== undefined) { if (!(Number(b.price_pi) > 0)) return { error: 'prix_invalide' }; set('price_pi', Number(b.price_pi)); }
  if (b.unit !== undefined) { if (!UNITS.includes(b.unit)) return { error: 'unite_invalide' }; set('unit', b.unit); }
  if (b.sale_mode !== undefined) { if (!SALE_MODES.includes(b.sale_mode)) return { error: 'mode_vente_invalide' }; set('sale_mode', b.sale_mode); }
  if (b.pricing_mode !== undefined) { if (!PRICING_MODES.includes(b.pricing_mode)) return { error: 'mode_prix_invalide' }; set('pricing_mode', b.pricing_mode); }
  for (const k of ['min_qty', 'step_qty']) if (b[k] !== undefined) { if (!(Number(b[k]) > 0)) return { error: 'quantite_invalide' }; set(k, Number(b[k])); }
  if (b.reference_weight_g !== undefined) {
    const w = num(b.reference_weight_g);
    if (w !== null && !(w > 0)) return { error: 'poids_invalide' };
    set('reference_weight_g', w);
  }
  if (b.price_valid_until !== undefined) set('price_valid_until', b.price_valid_until || null);
  for (const k of ['description', 'origin']) if (b[k] !== undefined) set(k, b[k] ? String(b[k]).slice(0, 1000) : null);
  if (b.category_id !== undefined) set('category_id', b.category_id || null);
  for (const k of ['active', 'is_wholesale', 'available']) if (b[k] !== undefined) set(k, !!b[k]);
  return { patch: p };
}

async function cleanPackaging(product, b, partial) {
  const p = {};
  if (!partial || b.label !== undefined) { if (!String(b.label || '').trim()) return { error: 'nom_requis' }; p.label = String(b.label).trim().slice(0, 60); }
  if (b.reference_weight_g !== undefined) {
    const w = num(b.reference_weight_g);
    if (w !== null && !(w > 0)) return { error: 'poids_invalide' };
    p.reference_weight_g = w;
  }
  if (!partial || b.base_qty !== undefined || b.reference_weight_g !== undefined) {
    const base = packagingBaseQty(product.unit, { base_qty: b.base_qty, reference_weight_g: b.reference_weight_g });
    if (!(base > 0)) { if (!partial) return { error: 'quantite_invalide' }; }
    else p.base_qty = Math.round(base * 1000) / 1000;
  }
  if (b.price_pi !== undefined) {
    const v = num(b.price_pi);
    if (v !== null && !(v > 0)) return { error: 'prix_invalide' };
    p.price_pi = v;
  }
  if (b.image_url !== undefined) p.image_url = b.image_url || null;
  if (b.price_valid_until !== undefined) p.price_valid_until = b.price_valid_until || null;
  if (b.active !== undefined) p.active = !!b.active;
  if (b.position !== undefined) p.position = Number(b.position) || 0;
  return { patch: p };
}

// L'administrateur gère tous les produits ; un vendeur seulement les siens.
const ownProduct = async (req, id) => {
  let q = db.from('products').select('*').eq('id', id);
  if (!req.isAdmin) q = q.eq('seller_id', req.seller.id);
  return (await q.maybeSingle()).data;
};

const packagingEffective = (product, k) => (k.price_pi != null ? Number(k.price_pi) : round7(Number(product.price_pi) * Number(k.base_qty)));

r.get('/seller/products', mySeller, async (req, res) => {
  let q = db.from('products').select('*, inventory(stock), product_packagings(*), product_images(url, position)').order('created_at', { ascending: false });
  if (!req.isAdmin) q = q.eq('seller_id', req.seller.id);
  const { data } = await q;
  res.json(data || []);
});

r.post('/seller/products', mySeller, validSeller, async (req, res) => {
  const b = req.body || {};
  const c = cleanProduct(b, false);
  if (c.error) return res.status(400).json({ error: c.error });
  const { data: p, error } = await db.from('products').insert({ seller_id: req.seller.id || null, ...c.patch }).select().single();
  if (error) return res.status(400).json({ error: 'creation_produit' });
  await db.from('inventory').insert({ product_id: p.id, stock: Math.max(0, Number(b.stock) || 0) });
  if (b.image_url) await db.from('product_images').insert({ product_id: p.id, url: b.image_url });
  await logPrice({ productId: p.id, price: p.price_pi, validUntil: p.price_valid_until, reason: 'prix initial', userId: req.user.id });
  for (const [i, k] of (Array.isArray(b.packagings) ? b.packagings : []).slice(0, 20).entries()) {
    const pc = await cleanPackaging(p, k, false);
    if (pc.error) continue;
    const { data: row } = await db.from('product_packagings').insert({ product_id: p.id, position: i, ...pc.patch }).select().single();
    if (row) await logPrice({ productId: p.id, packagingId: row.id, price: packagingEffective(p, row), reason: 'prix initial', userId: req.user.id });
  }
  res.json(p);
});

r.patch('/seller/products/:id', mySeller, validSeller, async (req, res) => {
  const { stock, image_url, ...rest } = req.body || {};
  const own = await ownProduct(req, req.params.id);
  if (!own) return res.status(404).json({ error: 'introuvable' });
  const c = cleanProduct(rest, true);
  if (c.error) return res.status(400).json({ error: c.error });
  const patch = c.patch;
  const priceChanged = patch.price_pi !== undefined && Number(patch.price_pi) !== Number(own.price_pi);
  if (priceChanged) patch.price_updated_at = new Date().toISOString();
  if (Object.keys(patch).length) await db.from('products').update(patch).eq('id', own.id);
  if (priceChanged || patch.price_valid_until !== undefined)
    await logPrice({ productId: own.id, price: patch.price_pi ?? own.price_pi, validUntil: patch.price_valid_until ?? own.price_valid_until, reason: rest.reason || 'modification du prix', userId: req.user.id });
  if (stock !== undefined && Number(stock) >= 0) await db.from('inventory').upsert({ product_id: own.id, stock: Number(stock), updated_at: new Date().toISOString() });
  if (image_url) {
    await db.from('product_images').delete().eq('product_id', own.id);
    await db.from('product_images').insert({ product_id: own.id, url: image_url });
  }
  res.json({ ok: true });
});

r.post('/seller/products/:id/packagings', mySeller, validSeller, async (req, res) => {
  const own = await ownProduct(req, req.params.id);
  if (!own) return res.status(404).json({ error: 'introuvable' });
  const { count } = await db.from('product_packagings').select('*', { count: 'exact', head: true }).eq('product_id', own.id);
  if ((count || 0) >= 20) return res.status(400).json({ error: 'trop_de_conditionnements' });
  const c = await cleanPackaging(own, req.body || {}, false);
  if (c.error) return res.status(400).json({ error: c.error });
  const { data: row, error } = await db.from('product_packagings').insert({ product_id: own.id, position: count || 0, ...c.patch }).select().single();
  if (error) return res.status(400).json({ error: 'creation_conditionnement' });
  await logPrice({ productId: own.id, packagingId: row.id, price: packagingEffective(own, row), validUntil: row.price_valid_until, reason: 'prix initial', userId: req.user.id });
  res.json(row);
});

r.patch('/seller/packagings/:id', mySeller, validSeller, async (req, res) => {
  const { data: k } = await db.from('product_packagings').select('*').eq('id', req.params.id).maybeSingle();
  const own = k && (await ownProduct(req, k.product_id));
  if (!own) return res.status(404).json({ error: 'introuvable' });
  const c = await cleanPackaging(own, req.body || {}, true);
  if (c.error) return res.status(400).json({ error: c.error });
  if (Object.keys(c.patch).length) await db.from('product_packagings').update(c.patch).eq('id', k.id);
  const after = { ...k, ...c.patch };
  if (packagingEffective(own, after) !== packagingEffective(own, k) || c.patch.price_valid_until !== undefined)
    await logPrice({ productId: own.id, packagingId: k.id, price: packagingEffective(own, after), validUntil: after.price_valid_until, reason: req.body?.reason || 'modification du prix', userId: req.user.id });
  res.json({ ok: true });
});

r.delete('/seller/packagings/:id', mySeller, validSeller, async (req, res) => {
  const { data: k } = await db.from('product_packagings').select('id, product_id').eq('id', req.params.id).maybeSingle();
  if (!k || !(await ownProduct(req, k.product_id))) return res.status(404).json({ error: 'introuvable' });
  await db.from('product_packagings').update({ active: false }).eq('id', k.id); // désactivé, jamais effacé : les commandes passées le référencent
  res.json({ ok: true });
});

r.get('/seller/products/:id/price-history', mySeller, async (req, res) => {
  if (!(await ownProduct(req, req.params.id))) return res.status(404).json({ error: 'introuvable' });
  const { data } = await db.from('price_history').select('*, product_packagings(label)').eq('product_id', req.params.id).order('created_at', { ascending: false }).limit(100);
  res.json(data || []);
});

// Actualisation groupée des prix selon l'approvisionnement : +/- x % sur tous les produits (ou une sélection).
r.post('/seller/prices/adjust', mySeller, validSeller, async (req, res) => {
  const { percent, productIds, reason, valid_until } = req.body || {};
  const pc = Number(percent);
  if (!Number.isFinite(pc) || pc === 0 || pc < -90 || pc > 300) return res.status(400).json({ error: 'pourcentage_invalide' });
  let q = db.from('products').select('*');
  if (!req.isAdmin) q = q.eq('seller_id', req.seller.id);
  if (Array.isArray(productIds) && productIds.length) q = q.in('id', productIds);
  const { data: prods } = await q;
  const k = 1 + pc / 100;
  const why = reason || `approvisionnement ${pc > 0 ? '+' : ''}${pc} %`;
  let n = 0;
  for (const p of prods || []) {
    const np = Math.max(0.0000001, round7(Number(p.price_pi) * k));
    await db.from('products').update({ price_pi: np, price_updated_at: new Date().toISOString(), ...(valid_until ? { price_valid_until: valid_until } : {}) }).eq('id', p.id);
    await logPrice({ productId: p.id, price: np, validUntil: valid_until, reason: why, userId: req.user.id });
    const { data: packs } = await db.from('product_packagings').select('*').eq('product_id', p.id).eq('active', true).not('price_pi', 'is', null);
    for (const pk of packs || []) {
      const pp = Math.max(0.0000001, round7(Number(pk.price_pi) * k));
      await db.from('product_packagings').update({ price_pi: pp }).eq('id', pk.id);
      await logPrice({ productId: p.id, packagingId: pk.id, price: pp, validUntil: valid_until, reason: why, userId: req.user.id });
    }
    n++;
  }
  res.json({ updated: n });
});

// Pesée (poids variable) : le vendeur indique le poids exact ; le serveur calcule le montant définitif.
r.post('/seller/order-items/:id/weigh', mySeller, validSeller, async (req, res) => {
  const { weight, unit } = req.body || {};
  let iq = db.from('order_items').select('*, orders(id, number, status, user_id, delivery_fee_pi)').eq('id', req.params.id);
  if (!req.isAdmin) iq = iq.eq('seller_id', req.seller.id);
  const { data: it } = await iq.maybeSingle();
  if (!it || !['a_peser', 'pese'].includes(it.weigh_status)) return res.status(404).json({ error: 'introuvable' });
  if (it.orders.status !== 'demande_poids') return res.status(409).json({ error: 'statut_invalide' });
  const w = weighLine(it, weight, unit);
  if (w.error) return res.status(400).json({ error: w.error });

  const delta = Math.round((w.qty - Number(it.stock_qty ?? it.quantity)) * 1000) / 1000;
  if (delta > 0) {
    const { data: ok } = await db.rpc('reserve_stock', { p_product: it.product_id, p_qty: delta });
    if (!ok) return res.status(409).json({ error: 'stock_insuffisant' });
  } else if (delta < 0) await db.rpc('release_stock', { p_product: it.product_id, p_qty: -delta });

  await db.from('order_items').update({
    weighed_qty: w.qty, quantity: w.qty, stock_qty: w.qty, line_total_pi: w.total, weigh_status: 'pese', weighed_at: new Date().toISOString()
  }).eq('id', it.id);

  const { data: all } = await db.from('order_items').select('line_total_pi, weigh_status').eq('order_id', it.order_id);
  let proposed = false;
  if (!(all || []).some((x) => x.weigh_status === 'a_peser')) {
    const subtotal = round7(all.reduce((s, x) => s + Number(x.line_total_pi), 0));
    const total = round7(subtotal + Number(it.orders.delivery_fee_pi));
    const { data: upd } = await db.from('orders').update({ subtotal_pi: subtotal, total_pi: total, status: 'montant_propose' }).eq('id', it.order_id).eq('status', 'demande_poids').select().maybeSingle();
    if (upd) {
      proposed = true;
      notify(it.orders.user_id, 'Montant définitif à valider', `Commande ${it.orders.number} : acceptez le montant pour payer en Pi.`, '/commandes');
    }
  }
  res.json({ ok: true, weighed_qty: w.qty, line_total_pi: w.total, amount_proposed: proposed });
});

// Envoi de photo (JPEG/PNG/WebP, 3 Mo max) vers le stockage Supabase. Le client redimensionne avant l'envoi.
const IMG_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const magicOk = (b, t) =>
  (t === 'image/jpeg' && b[0] === 0xff && b[1] === 0xd8) ||
  (t === 'image/png' && b.subarray(0, 4).toString('hex') === '89504e47') ||
  (t === 'image/webp' && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP');
r.post('/uploads', express.raw({ type: Object.keys(IMG_TYPES), limit: '3mb' }), async (req, res) => {
  const type = req.headers['content-type']?.split(';')[0];
  const buf = req.body;
  if (!IMG_TYPES[type] || !Buffer.isBuffer(buf) || !buf.length || !magicOk(buf, type)) return res.status(400).json({ error: 'image_invalide' });
  let owner = 'admin';
  if (req.user.role !== 'admin') {
    const { data: s } = await db.from('sellers').select('id').eq('user_id', req.user.id).eq('status', 'valide').maybeSingle();
    if (!s) return res.status(403).json({ error: 'vendeur_non_valide' });
    owner = s.id;
  }
  const path = `${owner}/${crypto.randomUUID()}.${IMG_TYPES[type]}`;
  const up = await db.storage.from('product-images').upload(path, buf, { contentType: type, upsert: false });
  if (up.error) { console.error('upload: echec stockage'); return res.status(502).json({ error: 'stockage' }); }
  res.json({ url: db.storage.from('product-images').getPublicUrl(path).data.publicUrl });
});

r.get('/seller/orders', mySeller, async (req, res) => {
  let oq = db.from('order_items').select('*, orders!inner(id, number, status, delivery_mode, address_snapshot, created_at)').neq('orders.status', 'en_attente_paiement').order('id', { ascending: false }).limit(100);
  oq = req.isAdmin ? oq.is('seller_id', null) : oq.eq('seller_id', req.seller.id);
  const { data } = await oq;
  res.json(data || []);
});

r.get('/seller/stats', mySeller, async (req, res) => {
  const { data } = await db.from('commissions').select('gross_pi, commission_pi, seller_net_pi, payout_status').eq('seller_id', req.seller.id);
  const sum = (k) => round7((data || []).reduce((s, c) => s + Number(c[k]), 0));
  res.json({ gross: sum('gross_pi'), commission: sum('commission_pi'), net: sum('seller_net_pi'), orders: (data || []).length });
});

/* ============ GESTION DES COMMANDES (vendeur concerné, gestionnaire, admin) ============ */
r.post('/orders/:id/status', async (req, res) => {
  const { status } = req.body || {};
  const { data: o } = await db.from('orders').select('*').eq('id', req.params.id).maybeSingle();
  if (!o) return res.status(404).json({ error: 'introuvable' });
  const staff = ['admin', 'gestionnaire', 'livreur'].includes(req.user.role);
  if (!staff) {
    const { data: s } = await db.from('sellers').select('id').eq('user_id', req.user.id).eq('status', 'valide').maybeSingle();
    const { data: mine } = s ? await db.from('order_items').select('id').eq('order_id', o.id).eq('seller_id', s.id).limit(1) : { data: [] };
    if (!mine?.length) return res.status(403).json({ error: 'acces_refuse' });
  }
  if (!(ORDER_FLOW[o.status] || []).includes(status)) return res.status(400).json({ error: 'transition_invalide' });
  await db.from('orders').update({ status }).eq('id', o.id);
  notify(o.user_id, 'Mise à jour de commande', `Commande ${o.number} : ${STATUS_FR[status] || status}`, '/commandes');
  res.json({ ok: true });
});

/* ============ ADMINISTRATEUR ============ */
const admin = requireRole('admin');

r.get('/admin/stats', admin, async (_req, res) => {
  const count = async (t, f) => {
    let q = db.from(t).select('*', { count: 'exact', head: true });
    if (f) q = f(q);
    return (await q).count || 0;
  };
  const { data: paid } = await db.from('orders').select('total_pi').in('status', ['payee', 'acceptee', 'en_preparation', 'en_livraison', 'livree']);
  const { data: com } = await db.from('commissions').select('commission_pi');
  res.json({
    clients: await count('users', (q) => q.eq('role', 'client')),
    sellers: await count('sellers', (q) => q.eq('status', 'valide')),
    products: await count('products', (q) => q.eq('active', true)),
    orders: await count('orders', (q) => q.neq('status', 'en_attente_paiement')),
    preparing: await count('orders', (q) => q.in('status', ['acceptee', 'en_preparation'])),
    delivered: await count('orders', (q) => q.eq('status', 'livree')),
    revenue_pi: round7((paid || []).reduce((s, o) => s + Number(o.total_pi), 0)),
    commissions_pi: round7((com || []).reduce((s, c) => s + Number(c.commission_pi), 0))
  });
});

// Statistiques par période : mensuelles (12 derniers mois) ou semestrielles (6 derniers semestres).
import { periodKeys, periodOf } from './periods.js';
const PAID = ['payee', 'acceptee', 'en_preparation', 'en_livraison', 'livree'];
r.get('/admin/stats/periods', admin, async (req, res) => {
  const by = req.query.by === 'semester' ? 'semester' : 'month';
  const keys = periodKeys(by);
  const rows = Object.fromEntries(keys.map((k) => [k, { period: k, orders: 0, sales_pi: 0, delivered: 0, commissions_pi: 0 }]));
  const { data: orders } = await db.from('orders').select('id, status, total_pi, created_at').in('status', [...PAID, 'annulee']).order('created_at', { ascending: false }).limit(5000);
  const ids = [];
  for (const o of orders || []) {
    const row = rows[periodOf(by, o.created_at)];
    if (!row || o.status === 'annulee') continue;
    row.orders++; row.sales_pi = round7(row.sales_pi + Number(o.total_pi));
    if (o.status === 'livree') row.delivered++;
    ids.push(o.id);
  }
  const { data: com } = await db.from('commissions').select('commission_pi, created_at').order('created_at', { ascending: false }).limit(5000);
  for (const c of com || []) { const row = rows[periodOf(by, c.created_at)]; if (row) row.commissions_pi = round7(row.commissions_pi + Number(c.commission_pi)); }
  let top = [];
  if (ids.length) {
    const { data: items } = await db.from('order_items').select('name, line_total_pi').in('order_id', ids.slice(0, 1000));
    const agg = {};
    for (const i of items || []) { const a = (agg[i.name] ||= { name: i.name, sales_pi: 0, count: 0 }); a.sales_pi = round7(a.sales_pi + Number(i.line_total_pi || 0)); a.count++; }
    top = Object.values(agg).sort((a, b) => b.sales_pi - a.sales_pi).slice(0, 5);
  }
  res.json({ by, periods: keys.map((k) => rows[k]), top });
});

r.get('/admin/sellers', admin, async (_req, res) => {
  const { data } = await db.from('sellers').select('*, users(username)').order('created_at', { ascending: false });
  res.json(data || []);
});
r.post('/admin/sellers/:id', admin, async (req, res) => {
  const { status, commission_rate } = req.body || {};
  const patch = {};
  if (['valide', 'suspendu', 'en_attente'].includes(status)) patch.status = status;
  if (commission_rate !== undefined && commission_rate >= 0 && commission_rate <= 50) patch.commission_rate = commission_rate;
  const { data: s } = await db.from('sellers').update(patch).eq('id', req.params.id).select().single();
  if (s && patch.status === 'valide') await db.from('users').update({ role: 'vendeur' }).eq('id', s.user_id).eq('role', 'client');
  if (s && patch.status) notify(s.user_id, 'Votre boutique', patch.status === 'valide' ? 'Votre boutique est validée : vous pouvez vendre.' : patch.status === 'suspendu' ? 'Votre boutique a été suspendue.' : 'Votre demande est en attente.', '/vendeur');
  res.json({ ok: true });
});

r.post('/admin/users/:id/suspend', admin, async (req, res) => {
  await db.from('users').update({ suspended: !!req.body?.suspended }).eq('id', req.params.id);
  res.json({ ok: true });
});
r.post('/admin/users/:id/role', admin, async (req, res) => {
  const { role } = req.body || {};
  if (!['client', 'vendeur', 'livreur', 'gestionnaire'].includes(role)) return res.status(400).json({ error: 'role_invalide' });
  await db.from('users').update({ role }).eq('id', req.params.id);
  res.json({ ok: true });
});

// Catalogue administrable sans développeur
r.post('/admin/categories', admin, async (req, res) => {
  const { name, parent_id, icon } = req.body || {};
  if (!name) return res.status(400).json({ error: 'nom_requis' });
  const { data, error } = await db.from('categories').insert({ name, slug: slugify(name), parent_id: parent_id || null, icon }).select().single();
  if (error) return res.status(400).json({ error: 'categorie_existante' });
  res.json(data);
});
r.patch('/admin/categories/:id', admin, async (req, res) => {
  const { name, icon, active, position } = req.body || {};
  const patch = Object.fromEntries(Object.entries({ name, icon, active, position }).filter(([, v]) => v !== undefined));
  await db.from('categories').update(patch).eq('id', req.params.id);
  res.json({ ok: true });
});
r.delete('/admin/products/:id', admin, async (req, res) => {
  await db.from('products').update({ active: false }).eq('id', req.params.id);
  res.json({ ok: true });
});
r.post('/admin/promotions', admin, async (req, res) => {
  const { product_id, discount_percent, title, ends_at } = req.body || {};
  const { data, error } = await db.from('promotions').insert({ product_id, discount_percent, title, ends_at: ends_at || null }).select().single();
  if (error) return res.status(400).json({ error: 'promotion_invalide' });
  res.json(data);
});
r.get('/admin/orders', admin, async (_req, res) => {
  const { data } = await db.from('orders').select('*, users(username)').order('created_at', { ascending: false }).limit(100);
  res.json(data || []);
});
r.get('/admin/commissions', admin, async (_req, res) => {
  const { data } = await db.from('commissions').select('*, sellers(shop_name)').order('created_at', { ascending: false }).limit(200);
  res.json(data || []);
});

export default r;
