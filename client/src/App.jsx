import { Privacy, Terms } from './pages/Legal.jsx';
import { Routes, Route, NavLink, Link } from 'react-router-dom';
import { useApp } from './store.jsx';
import Logo from './components/Logo.jsx';
import Home from './pages/Home.jsx';
import Categories from './pages/Categories.jsx';
import Product from './pages/Product.jsx';
import Cart from './pages/Cart.jsx';
import Orders from './pages/Orders.jsx';
import Profile from './pages/Profile.jsx';
import Seller from './pages/Seller.jsx';
import Admin from './pages/Admin.jsx';
import Notifications from './pages/Notifications.jsx';

export default function App() {
  const { count, toast, user, login, notifs } = useApp();
  return (
    <div className="app">
      <header className="top">
        <Link to="/"><Logo /></Link>
        {user ? (
          <div className="topr">
            <Link to="/notifications" className="bell" aria-label={`Notifications${notifs.unread ? `, ${notifs.unread} non lues` : ''}`}>
              🔔{notifs.unread > 0 && <b className="bdg">{notifs.unread > 99 ? '99+' : notifs.unread}</b>}
            </Link>
            <Link to="/profil" className="who">👤 {user.username}</Link>
          </div>
        ) : (
          <button className="btn sm ghost" onClick={login}>Connexion Pi</button>
        )}
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/produit/:id" element={<Product />} />
          <Route path="/panier" element={<Cart />} />
          <Route path="/commandes" element={<Orders />} />
          <Route path="/profil" element={<Profile />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/vendeur" element={<Seller />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/confidentialite" element={<Privacy />} />
          <Route path="/conditions" element={<Terms />} />
        </Routes>
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
      <nav className="tabs">
        <NavLink to="/" end>🏠<span>Accueil</span></NavLink>
        <NavLink to="/categories">🗂️<span>Catégories</span></NavLink>
        <NavLink to="/panier">🛒<span>Panier</span>{count > 0 && <b className="badge">{count}</b>}</NavLink>
        <NavLink to="/commandes">📦<span>Commandes</span></NavLink>
        <NavLink to="/profil">👤<span>Profil</span></NavLink>
      </nav>
    </div>
  );
}
