import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { fmt } from '../constants.js';

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const label = (p) => {
  const [y, x] = p.split('-');
  return x.startsWith('S') ? `${x === 'S1' ? '1ᵉʳ sem.' : '2ᵉ sem.'} ${y}` : `${MOIS[Number(x) - 1]} ${y}`;
};

export default function AdminStats() {
  const [by, setBy] = useState('month');
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); api(`/admin/stats/periods?by=${by}`).then(setD).catch(() => setD({ periods: [], top: [] })); }, [by]);
  const max = Math.max(0.0000001, ...(d?.periods || []).map((p) => p.sales_pi));
  const tot = (k) => (d?.periods || []).reduce((s, p) => s + p[k], 0);

  return (
    <section className="astats">
      <h3>📊 Statistiques</h3>
      <div className="chips">
        <button className={by === 'month' ? 'on' : ''} onClick={() => setBy('month')}>Mensuel (12 mois)</button>
        <button className={by === 'semester' ? 'on' : ''} onClick={() => setBy('semester')}>Semestriel</button>
      </div>
      {!d && <p className="muted">Chargement…</p>}
      {d && (
        <>
          <div className="stats grid4">
            <div><b>{fmt(tot('sales_pi'))}</b><span>Ventes</span></div>
            <div><b>{tot('orders')}</b><span>Commandes</span></div>
            <div><b>{tot('delivered')}</b><span>Livrées</span></div>
            <div><b>{fmt(tot('commissions_pi'))}</b><span>Commissions</span></div>
          </div>
          <div className="bars" role="img" aria-label="Ventes par période">
            {d.periods.map((p) => (
              <div className="bar" key={p.period} title={`${label(p.period)} : ${fmt(p.sales_pi)}`}>
                <i style={{ height: `${Math.max(2, (p.sales_pi / max) * 100)}%` }} />
                <span>{label(p.period).split(' ')[0]}</span>
              </div>
            ))}
          </div>
          <table className="ptable">
            <thead><tr><th>Période</th><th>Cmd</th><th>Ventes</th><th>Commission</th></tr></thead>
            <tbody>{[...d.periods].reverse().map((p) => (
              <tr key={p.period}><td>{label(p.period)}</td><td>{p.orders}</td><td>{fmt(p.sales_pi)}</td><td>{fmt(p.commissions_pi)}</td></tr>
            ))}</tbody>
          </table>
          {!!d.top.length && (
            <>
              <h4>Produits les plus vendus</h4>
              {d.top.map((t) => <div className="sum" key={t.name}><span>{t.name} ({t.count})</span><b>{fmt(t.sales_pi)}</b></div>)}
            </>
          )}
        </>
      )}
    </section>
  );
}
