import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { api, setToken } from './api.js';
import { piLogin, warmPi } from './pi.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const loadCart = () => {
  try { return JSON.parse(localStorage.getItem('hm_cart') || '[]').filter((i) => i.key); } catch { return []; }
};

export function Provider({ children }) {
  const [user, setUser] = useState(null);
  const [cart, setCart] = useState(loadCart);
  const [toast, setToast] = useState('');

  useEffect(() => localStorage.setItem('hm_cart', JSON.stringify(cart)), [cart]);
  useEffect(() => {
    if (localStorage.getItem('hm_token')) api('/me').then(setUser).catch(() => setToken(null));
  }, []);

  const notify = useCallback((m) => { setToast(m); setTimeout(() => setToast(''), 2800); }, []);
  const LOGIN_MSG = {
    pi_browser_requis: 'Ouvrez Home Market dans le Pi Browser',
    pi_refuse: 'Connexion refusée par Pi. Réessayez et acceptez la demande',
    pi_delai: 'Pi ne répond pas. Réessayez',
    reseau: 'Serveur injoignable (il se réveille, patientez 1 minute)',
    verification_pi_impossible: 'Pi n’a pas validé la connexion. Réessayez',
    pi_injoignable: 'Service Pi indisponible. Réessayez',
    compte_suspendu: 'Compte suspendu',
    creation_compte: 'Création du compte impossible, réessayez'
  };
  const [loggingIn, setLoggingIn] = useState(false);
  const login = async () => {
    if (loggingIn) return;
    setLoggingIn(true);
    notify('Connexion en cours… acceptez la demande de Pi');
    try { setUser(await piLogin()); notify('Connecté avec Pi'); }
    catch (e) { console.warn('login:', e.message, e.status || ''); notify((LOGIN_MSG[e.message] || 'Connexion impossible (' + e.message + ')') + (e.detail ? ' [' + e.detail + ']' : '')); }
    finally { setLoggingIn(false); }
  };
  const logout = () => { setToken(null); setUser(null); };

  // item : voir cartItem() dans constants.js ; une même ligne (produit + conditionnement) se cumule
  const addToCart = (item) => {
    setCart((c) => {
      const ex = c.find((i) => i.key === item.key);
      if (ex) return c.map((i) => (i.key === item.key ? { ...i, qty: +(i.qty + item.qty).toFixed(3) } : i));
      return [...c, item];
    });
    notify('Ajouté au panier');
  };
  const setQty = (key, qty) => setCart((c) => c.map((i) => (i.key === key ? { ...i, qty } : i)).filter((i) => i.qty > 0));
  // Réveille le serveur gratuit (il s'endort) et prépare le SDK Pi dès l'ouverture : les boutons répondent plus vite
  useEffect(() => { fetch('/api/health').catch(() => {}); warmPi(); }, []);

  // ---- Cloche de notifications ----
  const [notifs, setNotifs] = useState({ items: [], unread: 0 });
  const topSeen = useRef(null);
  const refreshNotifs = useCallback(async () => {
    if (!localStorage.getItem('hm_token')) return;
    try {
      const d = await api('/notifications');
      setNotifs(d);
      const top = d.items[0];
      if (topSeen.current !== null && top && top.id !== topSeen.current && !top.read) notify(`🔔 ${top.title}`);
      topSeen.current = top ? top.id : '';
    } catch { /* hors ligne : on réessaiera */ }
  }, [notify]);
  useEffect(() => {
    if (!user) { setNotifs({ items: [], unread: 0 }); topSeen.current = null; return undefined; }
    refreshNotifs();
    const t = setInterval(() => { if (!document.hidden) refreshNotifs(); }, 30000);
    const v = () => { if (!document.hidden) refreshNotifs(); };
    document.addEventListener('visibilitychange', v);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); };
  }, [user, refreshNotifs]);
  const markRead = async (id) => {
    setNotifs((n) => ({
      items: n.items.map((x) => (!id || x.id === id ? { ...x, read: true } : x)),
      unread: id ? Math.max(0, n.unread - (n.items.find((x) => x.id === id && !x.read) ? 1 : 0)) : 0
    }));
    try { await api('/notifications/read', { method: 'POST', body: id ? { id } : {} }); } catch { /* resynchronisé au prochain rafraîchissement */ }
  };

  const clearCart = () => setCart([]);
  const count = cart.length;

  return <Ctx.Provider value={{ user, login, logout, cart, addToCart, setQty, clearCart, count, notify, toast, notifs, markRead, refreshNotifs }}>{children}</Ctx.Provider>;
}
