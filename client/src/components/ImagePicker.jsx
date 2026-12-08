import { useState } from 'react';
import { uploadImage } from '../api.js';
import { LIBRARY_GROUPS } from '../constants.js';

// Réduit la photo (1200 px max, JPEG) avant l'envoi : rapide sur mobile, bien sous la limite de 3 Mo.
function shrink(file, max = 1200) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('image'))), 'image/jpeg', 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });
}

export default function ImagePicker({ value, onChange, label = 'Photo' }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [lib, setLib] = useState(false);

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true); setErr('');
    try { onChange(await uploadImage(await shrink(f))); }
    catch { setErr("L'envoi de la photo a échoué. Réessayez."); }
    setBusy(false);
  };

  return (
    <div className="picker">
      <div className="pv">{value ? <img src={value} alt="" /> : <span>📷</span>}</div>
      <div className="pa">
        <b>{label}</b>
        <label className="btn sm ghost tl">
          {busy ? 'Envoi…' : value ? 'Changer la photo' : 'Prendre / choisir une photo'}
          <input type="file" accept="image/*" hidden disabled={busy} onChange={pick} />
        </label>
        <button type="button" className="btn sm ghost" onClick={() => setLib(!lib)}>Bibliothèque de photos</button>
        {value && <button type="button" className="x" onClick={() => onChange('')}>Retirer</button>}
        {err && <small className="err">{err}</small>}
      </div>
      {lib && (
        <div className="lib">
          {LIBRARY_GROUPS.map((g) => (
            <section key={g.cat} className="libg">
              <h4>{g.icon} {g.cat}</h4>
              <div className="libgrid">
                {g.photos.map((l) => (
                  <button type="button" key={l.url} onClick={() => { onChange(l.url); setLib(false); }} title={l.label}>
                    <img src={l.url} alt={l.label} loading="lazy" /><small>{l.label}</small>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
