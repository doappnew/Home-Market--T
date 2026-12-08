import { Router } from 'express';
import { db, requireAuth, requireRole, round7 } from './lib.js';

const r = Router();
r.use(requireAuth);

const slugify = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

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
  res.json({ ok: true, status: 'en_attente' });
});

async function mySeller(req, res, next) {
  const { data: s } = await db.from('sellers').select('*').eq('user_id', req.user.id).maybeSingle();
  if (!s) return res.status(403).json({ error: 'pas_vendeur' });
  req.seller = s;
  next();
}
const validSeller = (req, res, next) =>
  req.seller.status === 'valide' ? next() : res.status(403).json({ error: 'vendeur_non_valide' });

r.get('/seller/me', mySeller, (req, res) => res.json(req.seller));

r.get('/seller/products', mySeller, async (req, res) => {
  const { data } = await db.from('products').select('*, inventory(stock)').eq('seller_id', req.seller.id).order('created_at', { ascending: false });
  res.json(data || []);
});

r.post('/seller/products', mySeller, validSeller, async (req, res) => {
  const b = req.body || {};
  if (!b.name || !(Number(b.price_pi) > 0)) return res.status(400).json({ error: 'donnees_invalides' });
  const { data: p, error } = await db.from('products').insert({
    seller_id: req.seller.id, category_id: b.category_id || null, name: b.name, description: b.description,
    price_pi: b.price_pi, unit: b.unit || 'kg', min_qty: b.min_qty || 1, step_qty: b.step_qty || 1,
    origin: b.origin, is_wholesale: !!b.is_wholesale
  }).select().single();
  if (error) return res.status(400).json({ error: 'creation_produit' });
  await db.from('inventory').insert({ product_id: p.id, stock: Number(b.stock) || 0 });
  if (b.image_url) await db.from('product_images').insert({ product_id: p.id, url: b.image_url });
  res.json(p);
});

r.patch('/seller/products/:id', mySeller, validSeller, async (req, res) => {
  const { stock, ...rest } = req.body || {};
  const allowed = ['name', 'description', 'price_pi', 'unit', 'min_qty', 'step_qty', 'origin', 'category_id', 'active', 'is_wholesale'];
  const patch = Object.fromEntries(Object.entries(rest).filter(([k]) => allowed.includes(k)));
  const { data: own } = await db.from('products').select('id').eq('id', req.params.id).eq('seller_id', req.seller.id).maybeSingle();
  if (!own) return res.status(404).json({ error: 'introuvable' });
  if (Object.keys(patch).length) await db.from('products').update(patch).eq('id', own.id);
  if (stock !== undefined) await db.from('inventory').upsert({ product_id: own.id, stock: Number(stock), updated_at: new Date().toISOString() });
  res.json({ ok: true });
});

r.get('/seller/orders', mySeller, async (req, res) => {
  const { data } = await db.from('order_items').select('*, orders!inner(id, number, status, delivery_mode, address_snapshot, created_at)').eq('seller_id', req.seller.id).neq('orders.status', 'en_attente_paiement').order('id', { ascending: false }).limit(100);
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
  await db.from('notifications').insert({ user_id: o.user_id, title: 'Mise à jour de commande', body: `${o.number} : ${status.replace('_', ' ')}` });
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
