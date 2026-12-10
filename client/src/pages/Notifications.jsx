import { useNavigate } from 'react-router-dom';
import { useApp } from '../store.jsx';

const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'à l’instant';
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

export default function Notifications() {
  const { user, login, notifs, markRead, refreshNotifs } = useApp();
  const nav = useNavigate();
  if (!user) return (
    <div className="empty"><span>🔔</span><p>Connectez-vous pour voir vos notifications.</p><button className="btn" onClick={login}>Connexion Pi</button></div>
  );
  const open = (n) => { markRead(n.id); if (n.link) nav(n.link); };
  return (
    <div className="detail">
      <div className="nhead">
        <h2>Notifications</h2>
        {notifs.unread > 0 && <button className="btn sm ghost" onClick={() => markRead()}>Tout marquer comme lu</button>}
      </div>
      {!notifs.items.length && (
        <div className="empty"><span>🔔</span><p>Aucune notification pour le moment.</p><button className="btn sm ghost" onClick={refreshNotifs}>Actualiser</button></div>
      )}
      {notifs.items.map((n) => (
        <button key={n.id} className={`notif ${n.read ? '' : 'new'}`} onClick={() => open(n)}>
          <b>{n.title}</b>
          {n.body && <span>{n.body}</span>}
          <small>{ago(n.created_at)}</small>
        </button>
      ))}
    </div>
  );
}
