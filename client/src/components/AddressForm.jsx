import { useState } from 'react';
import { BENIN, DEPARTEMENTS } from '../benin.js';

export const EMPTY_ADDR = { name: '', phone: '', whatsapp: '', departement: '', commune: '', arrondissement: '', quartier: '', rue: '', repere: '', instructions: '' };

const phoneOk = (v) => { const s = String(v || '').replace(/[\s.\-()]/g, '').replace(/^\+?229/, '').replace(/^00229/, ''); return /^\d+$/.test(s) && [8, 10].includes(s.length); };

// Retourne { champ: message } — vide si tout est correct.
export function checkAddress(a) {
  const e = {};
  if ((a.name || '').trim().length < 2) e.name = 'Indiquez votre nom complet.';
  if (!phoneOk(a.phone)) e.phone = 'Numéro béninois invalide (8 ou 10 chiffres).';
  if (a.whatsapp && !phoneOk(a.whatsapp)) e.whatsapp = 'Numéro WhatsApp invalide.';
  if (!a.departement) e.departement = 'Choisissez le département.';
  if (!a.commune) e.commune = 'Choisissez la commune.';
  if ((a.quartier || '').trim().length < 2) e.quartier = 'Indiquez le quartier ou le village.';
  if ((a.repere || '').trim().length < 3) e.repere = 'Indiquez un point de repère (école, marché, pharmacie…).';
  return e;
}

// Défini hors du formulaire : sinon React recrée les champs à chaque frappe et le clavier se ferme
function Fld({ k, label, req, children, hint, errors }) {
  return (
    <label className={`fld ${errors[k] ? 'bad' : ''}`}>
      <span>{label}{req && <i> *</i>}</span>
      {children}
      {errors[k] ? <em>{errors[k]}</em> : hint && <small>{hint}</small>}
    </label>
  );
}

export default function AddressForm({ value, onChange, errors = {} }) {
  const [gps, setGps] = useState('');
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const setDep = (e) => onChange({ ...value, departement: e.target.value, commune: '' });

  const locate = () => {
    if (!navigator.geolocation) return setGps('Position indisponible sur cet appareil.');
    setGps('Recherche de votre position…');
    navigator.geolocation.getCurrentPosition(
      (p) => { onChange({ ...value, lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }); setGps('Position enregistrée ✓'); },
      () => setGps('Position refusée. Vous pouvez continuer sans elle.'),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };


  return (
    <div className="addrform">
      <p className="muted">📍 Livraison au <b>Bénin</b> — renseignez précisément votre localisation pour être servi rapidement.</p>
      <Fld errors={errors} k="name" label="Nom complet" req><input autoComplete="name" value={value.name} onChange={set('name')} placeholder="Ex. Awa Koffi" /></Fld>
      <div className="two">
        <Fld errors={errors} k="phone" label="Téléphone" req><input inputMode="tel" autoComplete="tel" value={value.phone} onChange={set('phone')} placeholder="+229 01 97 00 00 00" /></Fld>
        <Fld errors={errors} k="whatsapp" label="WhatsApp" hint="Facultatif"><input inputMode="tel" value={value.whatsapp} onChange={set('whatsapp')} placeholder="Si différent" /></Fld>
      </div>
      <div className="two">
        <Fld errors={errors} k="departement" label="Département" req>
          <select value={value.departement} onChange={setDep}><option value="">Choisir…</option>{DEPARTEMENTS.map((d) => <option key={d}>{d}</option>)}</select>
        </Fld>
        <Fld errors={errors} k="commune" label="Commune" req>
          <select value={value.commune} onChange={set('commune')} disabled={!value.departement}><option value="">Choisir…</option>{(BENIN[value.departement] || []).map((c) => <option key={c}>{c}</option>)}</select>
        </Fld>
      </div>
      <Fld errors={errors} k="arrondissement" label="Arrondissement" hint="Facultatif"><input value={value.arrondissement} onChange={set('arrondissement')} placeholder="Ex. 3ᵉ arrondissement" /></Fld>
      <Fld errors={errors} k="quartier" label="Quartier / Village" req><input value={value.quartier} onChange={set('quartier')} placeholder="Ex. Fidjrossè, Akpakpa, Ganhi…" /></Fld>
      <Fld errors={errors} k="rue" label="Rue, lot, n° de maison" hint="Facultatif"><input value={value.rue} onChange={set('rue')} placeholder="Ex. Rue 123, lot 45, maison clôturée verte" /></Fld>
      <Fld errors={errors} k="repere" label="Point de repère" req><input value={value.repere} onChange={set('repere')} placeholder="Ex. À côté de l'école, derrière le marché…" /></Fld>
      <Fld errors={errors} k="instructions" label="Instructions pour le livreur" hint="Facultatif"><textarea value={value.instructions} onChange={set('instructions')} placeholder="Horaires, étage, personne à appeler…" /></Fld>
      <button type="button" className="btn ghost full" onClick={locate}>📡 {value.lat ? 'Mettre à jour ma position GPS' : 'Partager ma position GPS (facultatif)'}</button>
      {(gps || value.lat) && <small className="muted">{gps || 'Position enregistrée ✓'}</small>}
    </div>
  );
}
