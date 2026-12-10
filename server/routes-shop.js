import { cleanAddress } from './address.js';
import { Router } from 'express';
import { db, config, piFetch, signSession, requireAuth, requireRole, round7, priceMap, notify, adminIds, orderStaffIds } from './lib.js';
import { buildLine, packagingPrice, priceExpired } from './pricing.js';

const r = Router();

/* ================= AUTH ================= */
// Le navigateur n'envoie QUE l'accessToken. uid/username viennent de Pi (/v2/me).
r.post('/auth/login', async (req, res) => {
 try {
  const { accessToken } = req.body || {};
  if (!accessToken) return res.status(400).json({ error: 'token_manquant' });
  const me = await piFetch('/me', { token: accessToken });
  if (!me.ok) {
    console.error(`auth: verification Pi echouee (statut ${me.status})`);
    return res.status(me.status === 0 || me.status >= 500 ? 502 : 401).json({ error: me.status === 0 || me.status >= 500 ? 'pi_injoignable' : 'verification_pi_impossible' });
  }
  const { uid, username } = me.data;
  if (!uid || !username) { console.error('auth: reponse Pi sans uid/username'); return res.status(502).json({ error: 'pi_injoignable' }); }

  let { data: user, error: selErr } = await db.from('users').select('*').eq('pi_uid', uid).maybeSingle();
  if (selErr) { console.error('auth: lecture compte:', selErr.code, selErr.message); return res.status(500).json({ error: 'creation_compte' }); }
  if (!user) {
    const role = config.adminPiUsername && username.toLowerCase() === config.adminPiUsername ? 'admin' : 'client';
    const ins = await db.from('users').insert({ pi_uid: uid, username, role }).select().single();
    if (ins.error) { console.error('auth: creation compte:', ins.error.code, ins.error.message); return res.status(500).json({ error: 'creation_compte' }); }
    user = ins.data;
  } else if (user.username !== username) {
    await db.from('users').update({ username }).eq('id', user.id);
    user.username = username;
  }
  if (user.suspended) return res.status(403).json({ error: 'compte_suspendu' });
  res.json({ token: signSession(user), user: { id: user.id, username: user.username, role: user.role } });
 } catch (e) {
  console.error('auth: erreur inattendue', e.message);
  res.status(500).json({ error: 'creation_compte' });
 }
});

r.get('/notifications', requireAuth, async (req, res) => {
  const [list, unread] = await Promise.all([
    db.from('notifications').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(40),
    db.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', req.user.id).eq('read', false)
  ]);
  res.json({ items: list.data || [], unread: unread.count || 0 });
});
r.post('/notifications/read', requireAuth, async (req, res) => {
  let q = db.from('notifications').update({ read: true }).eq('user_id', req.user.id).eq('read', false);
  if (req.body?.id) q = q.eq('id', req.body.id);
  await q;
  res.json({ ok: true });
});

r.get('/me', requireAuth, (req, res) =>
  res.json({ id: req.user.id, username: req.user.username, role: req.user.role, phone: req.user.phone })
);

/* ================= CATALOGUE (public) ================= */
r.get('/categories', async (_req, res) => {
  const { data } = await db.from('categories').select('*').eq('active', true).order('position');
  res.json(data || []);
});

async function enrich(products) {
  if (!products.length) return [];
  const ids = products.map((p) => p.id);
  const promos = await priceMap(ids);
  const { data: inv } = await db.from('inventory').select('product_id, stock').in('product_id', ids);
  const { data: imgs } = await db.from('product_images').select('product_id, url, position').in('product_id', ids).order('position');
  const { data: packs } = await db.from('product_packagings').select('*').in('product_id', ids).eq('active', true).order('position');
  const stock = Object.fromEntries((inv || []).map((i) => [i.product_id, Number(i.stock)]));
  return products.map((p) => {
    const d = promos[p.id] || 0;
    const st = stock[p.id] ?? 0;
    const expired = priceExpired(p.price_valid_until);
    const packagings = (packs || []).filter((k) => k.product_id === p.id).map((k) => {
      const price = packagingPrice(p, k);
      return {
        id: k.id, label: k.label, base_qty: Number(k.base_qty), reference_weight_g: k.reference_weight_g == null ? null : Number(k.reference_weight_g),
        image: k.image_url, price_pi: price, final_price_pi: round7(price * (1 - d / 100)),
        in_stock: Math.floor(st / Number(k.base_qty) + 1e-9), expired: expired || priceExpired(k.price_valid_until)
      };
    });
    return {
      ...p,
      price_pi: Number(p.price_pi),
      promo_percent: d,
      final_price_pi: round7(Number(p.price_pi) * (1 - d / 100)),
      stock: st,
      price_expired: expired,
      purchasable: p.available && !expired,
      packagings,
      images: (imgs || []).filter((i) => i.product_id === p.id).map((i) => i.url)
    };
  });
}

r.get('/products', async (req, res) => {
  const { category, q, sort, wholesale, limit = 40 } = req.query;
  let query = db.from('products').select('*').eq('active', true).limit(Math.min(Number(limit), 100));
  if (category) {
    const { data: cat } = await db.from('categories').select('id').eq('slug', category).maybeSingle();
    if (cat) query = query.eq('category_id', cat.id);
  }
  if (q) query = query.ilike('name', `%${String(q).replace(/[%,]/g, '')}%`);
  if (wholesale === 'true') query = query.eq('is_wholesale', true);
  query = sort === 'price' ? query.order('price_pi') : query.order('created_at', { ascending: false });
  const { data, error } = await query;
  if (error) return res.status(500).json({ error: 'catalogue' });
  res.json(await enrich(data));
});

r.get('/products/:id', async (req, res) => {
  const { data } = await db.from('products').select('*').eq('id', req.params.id).eq('active', true).maybeSingle();
  if (!data) return res.status(404).json({ error: 'introuvable' });
  const [p] = await enrich([data]);
  const { data: reviews } = await db.from('reviews').select('rating, comment, created_at').eq('product_id', p.id).order('created_at', { ascending: false }).limit(20);
  res.json({ ...p, reviews: reviews || [] });
});

r.get('/home', async (_req, res) => {
  const { data: fresh } = await db.from('products').select('*').eq('active', true).order('created_at', { ascending: false }).limit(10);
  const { data: promoRows } = await db.from('promotions').select('product_id').eq('active', true).limit(10);
  let promos = [];
  if (promoRows?.length) {
    const { data } = await db.from('products').select('*').in('id', promoRows.map((p) => p.product_id)).eq('active', true);
    promos = data || [];
  }
  const { data: top } = await db.from('order_items').select('product_id').limit(500);
  const counts = {};
  (top || []).forEach((i) => i.product_id && (counts[i.product_id] = (counts[i.product_id] || 0) + 1));
  const bestIds = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id]) => id);
  let best = [];
  if (bestIds.length) {
    const { data } = await db.from('products').select('*').in('id', bestIds).eq('active', true);
    best = data || [];
  }
  res.json({ new: await enrich(fresh || []), promos: await enrich(promos), best: await enrich(best) });
});

/* ================= COMMANDES ================= */
// Le serveur recalcule TOUT : prix, promotions, stock, frais. Le navigateur n'envoie que {productId, packagingId?, quantity}.
// Poids variable : la commande reste en « demande_poids » ; aucun paiement tant que le vendeur n'a pas pesé
// et que le client n'a pas accepté le montant définitif.
r.post('/orders', requireAuth, async (req, res) => {
  const { items, deliveryMode = 'livraison', address } = req.body || {};
  if (!Array.isArray(items) || !items.length || items.length > 50) return res.status(400).json({ error: 'panier_invalide' });
  if (!['livraison', 'retrait'].includes(deliveryMode)) return res.status(400).json({ error: 'mode_invalide' });
  let cleanAddr = null;
  if (deliveryMode === 'livraison') {
    const c = cleanAddress(address);
    if (c.error) return res.status(400).json({ error: c.error });
    cleanAddr = c.address;
  }

  const ids = [...new Set(items.map((i) => i.productId))];
  const [{ data: prods }, { data: packRows }, promos] = await Promise.all([
    db.from('products').select('*').in('id', ids).eq('active', true),
    db.from('product_packagings').select('*').in('product_id', ids).eq('active', true),
    priceMap(ids)
  ]);
  const byId = Object.fromEntries((prods || []).map((p) => [p.id, p]));
  const packById = Object.fromEntries((packRows || []).map((k) => [k.id, k]));

  const lines = [];
  for (const it of items) {
    const p = byId[it.productId];
    if (!p) return res.status(400).json({ error: 'produit_invalide' });
    if (!p.available) return res.status(409).json({ error: 'produit_indisponible', product: p.name });
    const pack = it.packagingId ? packById[it.packagingId] : null;
    if (it.packagingId && (!pack || pack.product_id !== p.id)) return res.status(400).json({ error: 'conditionnement_invalide', product: p.name });
    if (priceExpired(p.price_valid_until) || (pack && priceExpired(pack.price_valid_until)))
      return res.status(409).json({ error: 'prix_expire', product: p.name });
    const l = buildLine(p, pack, it.quantity, promos[p.id] || 0);
    if (l.error) return res.status(400).json({ error: l.error, product: p.name });
    lines.push({ p, pack, ...l });
  }
  const needsWeighing = lines.some((l) => l.weigh_status === 'a_peser');
  const subtotal = round7(lines.reduce((s, l) => s + l.total, 0));
  const fee = deliveryMode === 'livraison' ? config.deliveryFeePi : 0;
  const total = round7(subtotal + fee);

  // Réservation atomique du stock (par produit : les lignes d'un même produit se cumulent)
  const reserved = [];
  for (const l of lines) {
    const { data: ok } = await db.rpc('reserve_stock', { p_product: l.p.id, p_qty: l.stock_qty });
    if (!ok) {
      for (const x of reserved) await db.rpc('release_stock', { p_product: x.p.id, p_qty: x.stock_qty });
      return res.status(409).json({ error: 'stock_insuffisant', product: l.p.name });
    }
    reserved.push(l);
  }

  const { data: order, error } = await db.from('orders').insert({
    user_id: req.user.id,
    status: needsWeighing ? 'demande_poids' : 'en_attente_paiement',
    delivery_mode: deliveryMode,
    address_snapshot: cleanAddr,
    subtotal_pi: subtotal,
    delivery_fee_pi: fee,
    total_pi: total
  }).select().single();
  if (error) {
    for (const x of reserved) await db.rpc('release_stock', { p_product: x.p.id, p_qty: x.stock_qty });
    return res.status(500).json({ error: 'commande' });
  }
  const ins = await db.from('order_items').insert(lines.map((l) => ({
    order_id: order.id, product_id: l.p.id, seller_id: l.p.seller_id, name: l.p.name,
    unit: l.p.unit, unit_price_pi: l.unit_price, quantity: l.quantity, line_total_pi: l.total,
    packaging_id: l.pack?.id || null, packaging_label: l.packaging_label, reference_weight_g: l.reference_weight_g,
    stock_qty: l.stock_qty, weigh_status: l.weigh_status, requested_qty: l.requested_qty ?? null
  })));
  if (ins.error) {
    await db.from('orders').delete().eq('id', order.id);
    for (const x of reserved) await db.rpc('release_stock', { p_product: x.p.id, p_qty: x.stock_qty });
    return res.status(500).json({ error: 'commande' });
  }
  if (needsWeighing) {
    orderStaffIds(order.id).then((ids) => notify(ids, 'Pesée demandée', `Commande ${order.number} : pesez les produits et indiquez le poids exact.`, '/vendeur'));
  }
  res.json({
    id: order.id, number: order.number, total_pi: total, subtotal_pi: subtotal, delivery_fee_pi: fee,
    status: order.status, requires_weighing: needsWeighing
  });
});

r.get('/orders', requireAuth, async (req, res) => {
  const { data } = await db.from('orders').select('*, order_items(*)').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(50);
  res.json(data || []);
});

// Le client accepte le montant définitif proposé après pesée : seulement alors le paiement Pi devient possible.
r.post('/orders/:id/accept-amount', requireAuth, async (req, res) => {
  const { data: o } = await db.from('orders').update({ status: 'en_attente_paiement' })
    .eq('id', req.params.id).eq('user_id', req.user.id).eq('status', 'montant_propose').select().maybeSingle();
  if (!o) return res.status(400).json({ error: 'statut_invalide' });
  orderStaffIds(o.id).then((ids) => notify(ids, 'Montant accepté', `Commande ${o.number} : le client a accepté le montant et va payer.`, '/vendeur'));
  res.json({ id: o.id, number: o.number, total_pi: Number(o.total_pi), subtotal_pi: Number(o.subtotal_pi), delivery_fee_pi: Number(o.delivery_fee_pi) });
});

// Refus du montant ou abandon de la demande : libère le stock réservé.
r.post('/orders/:id/refuse-amount', requireAuth, async (req, res) => {
  const { data: o } = await db.from('orders').update({ status: 'annulee' })
    .eq('id', req.params.id).eq('user_id', req.user.id).in('status', ['demande_poids', 'montant_propose']).select().maybeSingle();
  if (!o) return res.status(400).json({ error: 'statut_invalide' });
  await releaseOrderStock(o.id);
  orderStaffIds(o.id).then((ids) => notify(ids, 'Commande annulée', `Commande ${o.number} : le client a refusé ou abandonné.`, '/vendeur'));
  res.json({ ok: true });
});

r.post('/orders/:id/confirm-received', requireAuth, async (req, res) => {
  const { data: o } = await db.from('orders').select('*').eq('id', req.params.id).eq('user_id', req.user.id).maybeSingle();
  if (!o || o.status !== 'en_livraison') return res.status(400).json({ error: 'statut_invalide' });
  await db.from('orders').update({ status: 'livree' }).eq('id', o.id);
  orderStaffIds(o.id).then((ids) => notify(ids, 'Livraison confirmée', `Commande ${o.number} : le client a confirmé la réception.`, '/vendeur'));
  res.json({ ok: true });
});

/* ================= PAIEMENTS PI ================= */
async function releaseOrderStock(orderId) {
  const { data: its } = await db.from('order_items').select('product_id, quantity, stock_qty').eq('order_id', orderId);
  for (const i of its || []) if (i.product_id) await db.rpc('release_stock', { p_product: i.product_id, p_qty: i.stock_qty ?? i.quantity });
}

r.post('/payments/approve', requireAuth, async (req, res) => {
  const { paymentId, orderId } = req.body || {};
  if (!paymentId || !orderId) return res.status(400).json({ error: 'parametres' });
  // Les deux lectures partent ensemble : moins d'attente avant que Pi n'ouvre la fenêtre de paiement
  const [{ data: order }, pay] = await Promise.all([
    db.from('orders').select('*').eq('id', orderId).eq('user_id', req.user.id).maybeSingle(),
    piFetch(`/payments/${paymentId}`, { useKey: true })
  ]);
  if (!order) return res.status(404).json({ error: 'commande_introuvable' });
  if (order.status !== 'en_attente_paiement') return res.status(409).json({ error: 'deja_traitee' });
  if (!pay.ok) return res.status(502).json({ error: 'pi_indisponible', status: pay.status });
  const p = pay.data;
  if (p.metadata?.orderId !== order.id || Math.abs(Number(p.amount) - Number(order.total_pi)) > 1e-7)
    return res.status(400).json({ error: 'paiement_non_conforme' });
  if (p.user_uid && p.user_uid !== req.user.pi_uid) return res.status(403).json({ error: 'paiement_autre_utilisateur' });
  if (p.status?.developer_completed) return res.status(409).json({ error: 'deja_paye' });

  // Approbation Pi et enregistrement en base en parallèle (la ligne existe bien avant « complete »)
  const [ap] = await Promise.all([
    piFetch(`/payments/${paymentId}/approve`, { method: 'POST', useKey: true }),
    db.from('payments').upsert({ order_id: order.id, pi_payment_id: paymentId, amount_pi: order.total_pi, status: 'approuve' }, { onConflict: 'pi_payment_id' })
  ]);
  if (!ap.ok && ap.data?.error !== 'already_approved') return res.status(502).json({ error: 'approbation_echouee' });
  res.json({ ok: true });
});

r.post('/payments/complete', requireAuth, async (req, res) => {
  const { paymentId, txid } = req.body || {};
  if (!paymentId || !txid) return res.status(400).json({ error: 'parametres' });
  const { data: pay } = await db.from('payments').select('*, orders(*)').eq('pi_payment_id', paymentId).maybeSingle();
  if (!pay || pay.orders.user_id !== req.user.id) return res.status(404).json({ error: 'paiement_introuvable' });
  if (pay.status === 'complete') return res.json({ ok: true, already: true }); // idempotent

  const c = await piFetch(`/payments/${paymentId}/complete`, { method: 'POST', useKey: true, body: { txid } });
  if (!c.ok && c.data?.error !== 'already_completed') return res.status(502).json({ error: 'finalisation_echouee' });

  await db.from('payments').update({ status: 'complete', txid, completed_at: new Date().toISOString() }).eq('id', pay.id);
  if (pay.orders.status === 'en_attente_paiement') {
    await db.from('orders').update({ status: 'payee', paid_at: new Date().toISOString() }).eq('id', pay.order_id);
    // Commissions par vendeur
    const { data: its } = await db.from('order_items').select('seller_id, line_total_pi').eq('order_id', pay.order_id);
    const { data: sellers } = await db.from('sellers').select('id, commission_rate');
    const rate = Object.fromEntries((sellers || []).map((s) => [s.id, Number(s.commission_rate)]));
    const gross = {};
    (its || []).forEach((i) => (gross[i.seller_id] = (gross[i.seller_id] || 0) + Number(i.line_total_pi)));
    const rows = Object.entries(gross).map(([sid, g]) => {
      const rt = rate[sid] ?? 5;
      const com = round7((g * rt) / 100);
      return { order_id: pay.order_id, seller_id: sid === 'null' ? null : sid, gross_pi: round7(g), commission_pi: com, seller_net_pi: round7(g - com) };
    });
    if (rows.length) await db.from('commissions').insert(rows);
    notify(req.user.id, 'Commande payée', `Commande ${pay.orders.number} confirmée.`, '/commandes');
    orderStaffIds(pay.order_id).then((ids) => notify(ids, 'Nouvelle commande payée', `Commande ${pay.orders.number} à préparer.`, '/vendeur'));
  }
  res.json({ ok: true, number: pay.orders.number });
});

// Annulation côté utilisateur : libère le stock
r.post('/payments/cancel', requireAuth, async (req, res) => {
  const { orderId } = req.body || {};
  const { data: o } = await db.from('orders').select('*').eq('id', orderId).eq('user_id', req.user.id).maybeSingle();
  if (o && o.status === 'en_attente_paiement') {
    await db.from('orders').update({ status: 'annulee' }).eq('id', o.id);
    await releaseOrderStock(o.id);
  }
  res.json({ ok: true });
});

// Paiement incomplet retrouvé au login : on le finalise s'il a une txid
r.post('/payments/incomplete', requireAuth, async (req, res) => {
  const { payment } = req.body || {};
  const paymentId = payment?.identifier;
  const txid = payment?.transaction?.txid;
  if (!paymentId) return res.json({ ok: true });
  if (txid) {
    const { data: pay } = await db.from('payments').select('id').eq('pi_payment_id', paymentId).maybeSingle();
    if (pay) {
      const c = await piFetch(`/payments/${paymentId}/complete`, { method: 'POST', useKey: true, body: { txid } });
      if (c.ok || c.data?.error === 'already_completed') {
        const { data: row } = await db.from('payments').select('order_id').eq('pi_payment_id', paymentId).single();
        await db.from('payments').update({ status: 'complete', txid, completed_at: new Date().toISOString() }).eq('pi_payment_id', paymentId);
        await db.from('orders').update({ status: 'payee', paid_at: new Date().toISOString() }).eq('id', row.order_id).eq('status', 'en_attente_paiement');
      }
    }
  } else {
    await piFetch(`/payments/${paymentId}/cancel`, { method: 'POST', useKey: true });
  }
  res.json({ ok: true });
});

/* ================= FAVORIS / AVIS ================= */
r.get('/favorites', requireAuth, async (req, res) => {
  const { data } = await db.from('favorites').select('product_id').eq('user_id', req.user.id);
  res.json((data || []).map((f) => f.product_id));
});
r.post('/favorites/:id', requireAuth, async (req, res) => {
  const { data: ex } = await db.from('favorites').select('product_id').eq('user_id', req.user.id).eq('product_id', req.params.id).maybeSingle();
  if (ex) await db.from('favorites').delete().eq('user_id', req.user.id).eq('product_id', req.params.id);
  else await db.from('favorites').insert({ user_id: req.user.id, product_id: req.params.id });
  res.json({ favorite: !ex });
});
r.post('/reviews', requireAuth, async (req, res) => {
  const { productId, rating, comment } = req.body || {};
  if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'note_invalide' });
  const { data: bought } = await db.from('order_items').select('id, orders!inner(user_id,status)').eq('product_id', productId).eq('orders.user_id', req.user.id).eq('orders.status', 'livree').limit(1);
  if (!bought?.length) return res.status(403).json({ error: 'achat_requis' });
  await db.from('reviews').upsert({ product_id: productId, user_id: req.user.id, rating, comment: String(comment || '').slice(0, 500) }, { onConflict: 'product_id,user_id' });
  res.json({ ok: true });
});

export default r;
