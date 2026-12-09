import { Link } from 'react-router-dom';
import { useApp } from '../store.jsx';
import TestReceive from '../components/TestReceive.jsx';

export default function Profile() {
  const { user, login, logout } = useApp();
  if (!user) return (
    <div className="empty">
      <span>👤</span>
      <p>Connectez-vous avec votre compte Pi pour commander, suivre vos commandes et vendre vos produits.</p>
      <button className="btn" onClick={login}>Connexion Pi</button>
      <small className="muted">À ouvrir dans le Pi Browser.</small>
      <p className="legalLinks"><Link to="/conditions">Conditions d'utilisation</Link> · <Link to="/confidentialite">Confidentialité</Link></p>
    </div>
  );
  return (
    <>
      <h2>👤 {user.username}</h2>
      <p className="muted">Rôle : {user.role}</p>
      <div className="menu">
        <Link to="/commandes">📦 Mes commandes</Link>
        <Link to="/vendeur">🏪 Espace vendeur</Link>
        {user.role === 'admin' && <Link to="/admin">🛠️ Administration</Link>}
      </div>
      <TestReceive />
      <button className="btn ghost full" onClick={logout}>Déconnexion</button>
      <p className="legalLinks"><Link to="/conditions">Conditions d'utilisation</Link> · <Link to="/confidentialite">Confidentialité</Link></p>
    </>
  );
}
