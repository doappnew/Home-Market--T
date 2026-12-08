import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setToken } from './api.js';
import { piLogin } from './pi.js';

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
  const login = async () => {
    try { setUser(await piLogin()); notify('Connecté avec Pi'); }
    catch (e) { notify(e.message === 'pi_browser_requis' ? 'Ouvrez Home Market dans le Pi Browser' : 'Connexion Pi impossible'); }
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
  const clearCart = () => setCart([]);
  const count = cart.length;

  return <Ctx.Provider value={{ user, login, logout, cart, addToCart, setQty, clearCart, count, notify, toast }}>{children}</Ctx.Provider>;
}
