import { BENIN } from './benin.js';

const txt = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// Numéros béninois : 8 chiffres (ancien format) ou 10 chiffres (format 01xxxxxxxx), avec ou sans +229.
export function normalizePhone(v) {
  let s = String(v ?? '').replace(/[\s.\-()]/g, '');
  s = s.replace(/^\+?229/, '').replace(/^00229/, '');
  if (!/^\d+$/.test(s) || ![8, 10].includes(s.length)) return null;
  return '+229' + s;
}

// Renvoie { address } nettoyée ou { error }. Le serveur ne fait confiance à rien venant du navigateur.
export function cleanAddress(a) {
  if (!a || typeof a !== 'object') return { error: 'adresse_requise' };
  const name = txt(a.name, 80);
  const phone = normalizePhone(a.phone);
  const whatsapp = a.whatsapp ? normalizePhone(a.whatsapp) : null;
  const departement = txt(a.departement, 40);
  const commune = txt(a.commune, 60);
  const quartier = txt(a.quartier, 80);
  const repere = txt(a.repere, 160);
  if (name.length < 2) return { error: 'adresse_nom' };
  if (!phone) return { error: 'adresse_telephone' };
  if (a.whatsapp && !whatsapp) return { error: 'adresse_telephone' };
  if (!BENIN[departement]) return { error: 'adresse_departement' };
  if (!BENIN[departement].includes(commune)) return { error: 'adresse_commune' };
  if (quartier.length < 2) return { error: 'adresse_quartier' };
  if (repere.length < 3) return { error: 'adresse_repere' };
  const lat = Number(a.lat), lng = Number(a.lng);
  const gps = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat: +lat.toFixed(6), lng: +lng.toFixed(6) } : null;
  return {
    address: {
      name, phone, whatsapp, pays: 'Bénin', departement, commune,
      arrondissement: txt(a.arrondissement, 60), quartier, rue: txt(a.rue, 120), repere,
      instructions: txt(a.instructions, 300), ...(gps || {}),
      // champs historiques conservés pour l'affichage existant
      city: commune, neighborhood: quartier, details: repere
    }
  };
}
