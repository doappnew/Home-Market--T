import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import ProductCard from '../components/ProductCard.jsx';

const BANNERS = [
  { t: 'Votre marché, au bout des doigts !', s: 'Produits vivriers livrés chez vous', img: 'legumes-varies' },
  { t: 'Ravitaillement en gros', s: 'Sacs, cartons, caisses et lots', img: 'legumineuses-sacs-marche' },
  { t: 'Payez simplement en Pi', s: 'Rapide et sécurisé', img: 'fruits-etal' }
];

function Section({ title, list }) {
  if (!list.length) return null;
  return (
    <section>
      <h3>{title}</h3>
      <div className="row">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div>
    </section>
  );
}

export default function Home() {
  const [data, setData] = useState(null);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState('');
  const [b, setB] = useState(0);
  const [err, setErr] = useState(false);
  const nav = useNavigate();

  useEffect(() => {
    api('/home').then(setData).catch(() => { setErr(true); setData({ new: [], promos: [], best: [] }); });
    api('/categories').then(setCats).catch(() => {});
    const t = setInterval(() => setB((x) => (x + 1) % BANNERS.length), 3500);
    return () => clearInterval(t);
  }, []);

  const empty = data && !data.new.length && !data.promos.length && !data.best.length;

  return (
    <>
      <form className="search" onSubmit={(e) => { e.preventDefault(); nav(`/categories?q=${encodeURIComponent(q)}`); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un produit…" aria-label="Rechercher" />
        <button className="btn" aria-label="Lancer la recherche">🔍</button>
      </form>
      <div className="banner" key={b} style={{ backgroundImage: `linear-gradient(100deg, rgba(10,60,30,.72) 0%, rgba(10,60,30,.35) 55%, rgba(10,60,30,.05) 100%), url(/bibliotheque/${BANNERS[b].img}.jpg)` }}>
        <strong>{BANNERS[b].t}</strong>
        <span>{BANNERS[b].s}</span>
      </div>
      <div className="cats">
        {cats.map((c) => (
          <Link key={c.id} to={`/categories?c=${c.slug}`}><span>{c.icon}</span>{c.name}</Link>
        ))}
      </div>
      {!data && <p className="muted">Chargement…</p>}
      {err && <p className="notice">Impossible de charger le catalogue. Vérifiez votre connexion.</p>}
      <Section title="🔥 Promotions du jour" list={data?.promos || []} />
      <Section title="🥬 Nouveaux arrivages" list={data?.new || []} />
      <Section title="⭐ Meilleures ventes" list={data?.best || []} />
      {empty && !err && <p className="muted">Les vendeurs publient bientôt leurs produits. Revenez vite !</p>}
    </>
  );
}
