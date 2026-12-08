import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import ProductCard from '../components/ProductCard.jsx';

export default function Categories() {
  const [sp, setSp] = useSearchParams();
  const c = sp.get('c') || '';
  const q = sp.get('q') || '';
  const [cats, setCats] = useState([]);
  const [list, setList] = useState(null);
  const [sort, setSort] = useState('recent');
  const [wholesale, setWholesale] = useState(false);

  useEffect(() => { api('/categories').then(setCats).catch(() => {}); }, []);
  useEffect(() => {
    setList(null);
    const p = new URLSearchParams({ sort, ...(c && { category: c }), ...(q && { q }), ...(wholesale && { wholesale: 'true' }) });
    api('/products?' + p).then(setList).catch(() => setList([]));
  }, [c, q, sort, wholesale]);

  return (
    <>
      <div className="chips">
        <button className={!c ? 'on' : ''} onClick={() => setSp(q ? { q } : {})}>Tout</button>
        {cats.map((x) => (
          <button key={x.id} className={c === x.slug ? 'on' : ''} onClick={() => setSp({ c: x.slug })}>{x.icon} {x.name}</button>
        ))}
      </div>
      <div className="filters">
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Trier">
          <option value="recent">Plus récents</option>
          <option value="price">Prix croissant</option>
        </select>
        <label><input type="checkbox" checked={wholesale} onChange={(e) => setWholesale(e.target.checked)} /> Gros uniquement</label>
      </div>
      {q && <p className="muted">Résultats pour « {q} »</p>}
      {list === null && <p className="muted">Chargement…</p>}
      <div className="grid">{(list || []).map((p) => <ProductCard key={p.id} p={p} />)}</div>
      {list && !list.length && <p className="muted">Aucun produit trouvé.</p>}
    </>
  );
}
