// Affiche une adresse de livraison structurée (ancien format {city, neighborhood, details} accepté).
export default function AddressView({ a }) {
  if (!a) return null;
  const place = [a.quartier || a.neighborhood, a.arrondissement, a.commune || a.city, a.departement].filter(Boolean).join(', ');
  const tel = a.phone ? String(a.phone).replace(/[^\d+]/g, '') : '';
  const wa = (a.whatsapp || a.phone) ? String(a.whatsapp || a.phone).replace(/\D/g, '') : '';
  return (
    <div className="addrview">
      <b>📍 {a.name || 'Client'}</b>
      <span>{place}{a.pays ? ` — ${a.pays}` : ''}</span>
      {a.rue && <span>🏠 {a.rue}</span>}
      {(a.repere || a.details) && <span>🧭 Repère : {a.repere || a.details}</span>}
      {a.instructions && <span>💬 {a.instructions}</span>}
      <span className="acts">
        {tel && <a href={`tel:${tel}`}>📞 {a.phone}</a>}
        {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">WhatsApp</a>}
        {a.lat && a.lng && <a href={`https://www.google.com/maps?q=${a.lat},${a.lng}`} target="_blank" rel="noreferrer">🗺️ Voir sur la carte</a>}
      </span>
    </div>
  );
}
