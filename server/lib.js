import { createClient } from '@supabase/supabase-js';
import jwt from 'jsonwebtoken';

export const config = {
  port: process.env.PORT || 3000,
  piApiKey: process.env.PI_API_KEY,
  jwtSecret: process.env.JWT_SECRET,
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseKey: process.env.SUPABASE_SERVICE_KEY,
  adminPiUsername: (process.env.ADMIN_PI_USERNAME || '').toLowerCase(),
  deliveryFeePi: Number(process.env.DELIVERY_FEE_PI || 0.5),
  piSandbox: process.env.PI_SANDBOX === 'true'
};

export const db = createClient(config.supabaseUrl, config.supabaseKey || 'cle-manquante', {
  auth: { persistSession: false }
});

const PI_API = 'https://api.minepi.com/v2';

// Journal : code HTTP + code d'erreur Pi, jamais les clés ni les jetons.
export async function piFetch(path, { method = 'GET', body, token, useKey } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (useKey) headers.Authorization = `Key ${config.piApiKey}`;
  let res;
  try {
    res = await fetch(PI_API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    console.error(`pi: API Pi ${method} ${path.replace(/[0-9a-zA-Z_-]{20,}/g, '{id}')} injoignable ${e.cause?.code || e.message}`);
    return { ok: false, status: 0, data: {} };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`pi: API Pi ${method} ${path.replace(/[0-9a-zA-Z_-]{20,}/g, '{id}')} ${res.status} ${data.error || data.error_message || ''}`);
  }
  return { ok: res.ok, status: res.status, data };
}

export const signSession = (user) =>
  jwt.sign({ uid: user.id, role: user.role }, config.jwtSecret, { expiresIn: '7d' });

// Authentification : le rôle est relu en base à chaque appel.
export async function requireAuth(req, res, next) {
  try {
    const h = req.headers.authorization || '';
    const raw = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!raw) return res.status(401).json({ error: 'non_authentifie' });
    const { uid } = jwt.verify(raw, config.jwtSecret);
    const { data: user } = await db.from('users').select('*').eq('id', uid).single();
    if (!user || user.suspended) return res.status(403).json({ error: 'compte_indisponible' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'session_invalide' });
  }
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'acces_refuse' });

export const round7 = (n) => Math.round(n * 1e7) / 1e7;

// Prix effectif après promotion active
export async function priceMap(productIds) {
  const now = new Date().toISOString();
  const { data: promos } = await db
    .from('promotions')
    .select('product_id, discount_percent')
    .in('product_id', productIds)
    .eq('active', true)
    .lte('starts_at', now)
    .or(`ends_at.is.null,ends_at.gte.${now}`);
  const map = {};
  (promos || []).forEach((p) => {
    map[p.product_id] = Math.max(map[p.product_id] || 0, Number(p.discount_percent));
  });
  return map;
}
