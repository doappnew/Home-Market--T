import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setToken } from './api.js';
import { piLogin } from './pi.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function Provider({ children }) {
  const [user, setUser] = useState(null);
  const [cart, setCart] = useState(() => JSON.parse(localStorage.getItem('hm_cart') || '[]'));
  const [toast, setToast] = useState('');

  useEffect(() => localStorage.setItem('hm_cart', JSON.stringify(cart)), [cart]);
  useEffect(() => {
    if (localStorage.getItem('hm_token')) api('/me').then(setUser).catch(() => setToken(null));
  }, []);

  const notify = useCallback((m) => { setToast(m); setTimeout(() => setToast(''), 2800); }, []);
  const login = async () => {
    try { setUser(await piLogin()); notify('Connecté avec Pi'); }
    catch (e) { notify(e.message === 'pi_browser_requis' ? 'Ouvrez Home Market dans le Pi Browser' : 'Connexion Pi impossible'); }
  };
  const logout = () => { setToken(null); setUser(null); };

  const addToCart = (p, qty) => {
    setCart((c) => {
      const ex = c.find((i) => i.id === p.id);
      if (ex) return c.map((i) => (i.id === p.id ? { ...i, qty: +(i.qty + qty).toFixed(3) } : i));
      return [...c, { id: p.id, name: p.name, unit: p.unit, price: p.final_price_pi, image: p.images?.[0], min: p.min_qty, step: p.step_qty, qty }];
    });
    notify('Ajouté au panier');
  };
  const setQty = (id, qty) => setCart((c) => c.map((i) => (i.id === id ? { ...i, qty } : i)).filter((i) => i.qty > 0));
  const clearCart = () => setCart([]);
  const count = cart.length;

  return <Ctx.Provider value={{ user, login, logout, cart, addToCart, setQty, clearCart, count, notify, toast }}>{children}</Ctx.Provider>;
}
