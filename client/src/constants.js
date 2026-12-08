export const STATUS = {
  demande_poids: 'En attente de pesée',
  montant_propose: 'Montant à valider',
  en_attente_paiement: 'En attente de paiement',
  paiement_en_cours: 'Paiement en cours',
  payee: 'Payée',
  acceptee: 'Acceptée par le vendeur',
  en_preparation: 'En préparation',
  prete_retrait: 'Prête pour retrait',
  en_livraison: 'En cours de livraison',
  livree: 'Livrée',
  annulee: 'Annulée',
  remboursement_en_cours: 'Remboursement en cours',
  remboursee: 'Remboursée'
};
export const UNITS = ['kg', 'g', 'litre', 'piece', 'botte', 'tas', 'sachet', 'filet', 'panier', 'sac', 'carton', 'caisse', 'lot'];
export const UNIT_LABEL = { kg: 'kg', g: 'g', litre: 'litre', piece: 'pièce', botte: 'botte', tas: 'tas', sachet: 'sachet', filet: 'filet', panier: 'panier', sac: 'sac', carton: 'carton', caisse: 'caisse', lot: 'lot' };
export const PRICE_PER = { kg: 'par kilogramme', g: 'par gramme', litre: 'par litre', piece: 'par pièce', botte: 'par botte', tas: 'par tas', sachet: 'par sachet', filet: 'par filet', panier: 'par panier', sac: 'par sac', carton: 'par carton', caisse: 'par caisse', lot: 'par lot' };
export const SALE_MODES = {
  kilogramme: 'Au kilogramme', gramme: 'Au gramme', litre: 'Au litre', piece: 'À la pièce', botte: 'En botte', tas: 'En tas',
  sachet: 'En sachet', filet: 'En filet', panier: 'En panier', sac: 'En sac', carton: 'En carton', caisse: 'En caisse', lot: 'En lot'
};
export const fmt = (n) => `${Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 4 })} π`;

// Quantité lisible : 0,5 kg -> « 500 g »
export function fmtQty(q, unit) {
  q = Number(q);
  if (unit === 'kg' && q < 1) return `${+(q * 1000).toFixed(0)} g`;
  if (unit === 'litre' && q < 1) return `${+(q * 1000).toFixed(0)} ml`;
  return `${+q.toFixed(3)} ${UNIT_LABEL[unit] || unit}`;
}
export const fmtWeightG = (g) => (g >= 1000 ? `${+(g / 1000).toFixed(3)} kg` : `${+Number(g).toFixed(1)} g`);

// Ligne de panier (affichage seulement : le serveur recalcule tout à la validation)
export const cartItem = (p, pack, qty) => ({
  key: `${p.id}:${pack?.id || '-'}`, id: p.id, packagingId: pack?.id || null, name: p.name, label: pack?.label || null,
  unit: p.unit, price: pack ? pack.final_price_pi : p.final_price_pi, qty,
  image: pack?.image || p.images?.[0], min: pack ? 1 : Number(p.min_qty) || 1, step: pack ? 1 : Number(p.step_qty) || 1,
  variable: p.pricing_mode === 'poids_variable', pack: !!pack
});

// Photos prêtes à l'emploi (dossier public/bibliotheque), rangées par catégorie
const G = (cat, icon, items) => ({ cat, icon, photos: items.map(([f, label]) => ({ url: `/bibliotheque/${f}.jpg`, label })) });
export const LIBRARY_GROUPS = [
  G('Légumes et condiments', '🥬', [
    ['tomate', 'Tomate'], ['tomates-en-filet', 'Tomates en filet'], ['tomates-barquettes', 'Tomates en barquettes'],
    ['oignon-jaune', 'Oignon'], ['oignons-rouges-et-blancs', 'Oignons rouges et blancs'], ['oignons-sacs-papier', 'Oignons en sacs'], ['echalote', 'Échalote'],
    ['ail', 'Ail'], ['ail-echalote-gingembre', 'Ail, échalote, gingembre'], ['gingembre-sacs', 'Gingembre'], ['gingembre-ail-barquettes', 'Gingembre et ail'],
    ['poivron-rouge', 'Poivron rouge'], ['poivron-vert', 'Poivron vert'], ['carotte-botte', 'Carottes'], ['concombre', 'Concombre'],
    ['laitue', 'Laitue'], ['chou-fleur', 'Chou-fleur'], ['chou-de-savoie', 'Chou de Savoie'], ['choux-fleurs-salades', 'Choux et salades'],
    ['gombo-panier', 'Gombo en panier'], ['gombo-bottes', 'Gombo en bottes'], ['gombo-vrac', 'Gombo en vrac'],
    ['persil-botte', 'Persil en botte'], ['coriandre-persil', 'Coriandre et persil'], ['coriandre-bottes', 'Coriandre en bottes'], ['coriandre-marche', 'Coriandre (marché)'],
    ['legumes-feuilles-marche', 'Légumes-feuilles'], ['legumes-varies', 'Légumes variés'], ['legumes-panier', 'Panier de légumes'], ['legumes-verts', 'Légumes verts']]),
  G('Fruits', '🍍', [['fruits-etal', 'Fruits (étal)'], ['mangues-bananes-oranges', 'Mangues, bananes, oranges']]),
  G('Épices et assaisonnements', '🌶️', [
    ['piment-rouge', 'Piment rouge'], ['piments-sachets', 'Piments en sachets'], ['piments-sachets-transparents', 'Piments en sachets (vrac)'], ['piments-feuille-bananier', 'Piments en feuille']]),
  G('Céréales et grains', '🌾', [['sacs-grains-transparents', 'Grains en sacs transparents'], ['farines-sachets-transparents', 'Farines en sachets']]),
  G('Légumineuses et oléagineux', '🫘', [
    ['haricots-sacs-marche', 'Haricots en sacs (marché)'], ['haricots-sacs-gros-plan', 'Haricots en sacs'], ['haricots-niebe-sachets', 'Haricots et niébé en sachets'],
    ['legumineuses-sachets-assortis', 'Légumineuses assorties'], ['legumineuses-sacs-marche', 'Légumineuses en sacs']]),
  G('Tubercules et féculents', '🍠', [
    ['manioc-bol', 'Manioc'], ['manioc-coupe-tranches', 'Manioc en morceaux'], ['manioc-epluche', 'Manioc épluché'], ['manioc-patate-douce-etal', 'Manioc et patate douce (étal)'],
    ['patate-douce-manioc', 'Patate douce et manioc'], ['igname-patate-douce-etal', 'Igname et patate douce'], ['taro-balance', 'Taro (balance)'], ['tubercules-paniers', 'Tubercules en paniers']]),
  G('Protéines et produits animaux', '🐟', [
    ['poisson-fume-sachets', 'Poisson fumé en sachets'], ['poisson-fume-empile', 'Poisson fumé'], ['poisson-fume-paniers', 'Poisson fumé en paniers'],
    ['poisson-frais-feuille-banane', 'Poisson frais'], ['crevettes-sechees-sachets', 'Crevettes séchées en sachets'], ['crevettes-sacs-zip', 'Crevettes séchées en sacs']])
];
// Photos supplémentaires, ajoutées à leur catégorie
const EXTRA = {
  'Légumes et condiments': [['tomates-gros-plan', "Tomates fraîches"], ['oignons-blancs-etal', 'Oignons blancs (étal)'], ['tomates-calibres', 'Tomates calibrées'], ['tomates-cerises-barquettes', 'Tomates cerises'], ['sachets-ail-gingembre-oignon', 'Ail, gingembre, oignon en sachets']],
  'Épices et assaisonnements': [['gingembre-ail-poudre-sachets', "Gingembre et ail en poudre (sachets)"], ['epices-melangees-sachets', "Épices mélangées en sachets"], ['piment-sachets-individuels', "Piment en sachets individuels"], ['gingembre-ail-poudre', 'Gingembre et ail en poudre'], ['piment-moulu-sachet', 'Piment moulu'], ['sachets-piment', 'Piment en sachets'], ['sachets-epices-1', 'Épices en sachets 1'], ['sachets-epices-2', 'Épices en sachets 2'], ['sachets-epices-3', 'Épices en sachets 3'], ['sachets-epices-4', 'Épices en sachets 4'], ['sachets-epices-5', 'Épices en sachets 5'], ['sachets-epices-6', 'Épices en sachets 6']],
  'Céréales et grains': [['marque-garri', 'Gari'], ['marque-farines-1', 'Farines 1'], ['marque-farines-2', 'Farines 2'], ['marque-farines-3', 'Farines 3'], ['marque-farines-4', 'Farines 4'], ['marque-farines-5', 'Farines 5'], ['marque-fonio-2', 'Fonio'], ['marque-fonio-kraft', 'Fonio (sac kraft)'], ['marque-sacs-kraft', 'Céréales en sacs kraft'], ['marque-sacs-ferme', 'Farines et grains (ferme)']],
  'Légumineuses et oléagineux': [['haricots-bio-paquets', "Haricots bio en paquets"], ['marque-agrotopos', 'Légumineuses en sachets'], ['marque-bio-1', 'Haricots bio'], ['marque-campo-largo', 'Haricots en paquets'], ['marque-hh-grocery', 'Légumineuses en paquets'], ['marque-wisefoods', 'Graines (étal) 1'], ['marque-wisefoods-2', 'Graines (étal) 2'], ['texte-graines-100g', 'Graines 100 g'], ['texte-graines-russe', 'Graines en sachets 1'], ['texte-graines-sacs', 'Graines en sachets 2']],
  'Tubercules et féculents': [['etiquette-prix-tubercules', 'Tubercules (étal)'], ['marque-igname-bassines', 'Igname en bassines'], ['personnes-marche-igname', 'Igname (marché) 1'], ['personnes-marche-igname-2', 'Igname (marché) 2'], ['personnes-marche-igname-3', 'Igname (marché) 3'], ['personnes-marche-tubercules', 'Tubercules (marché)']],
  'Protéines et produits animaux': [['crevettes-sachet-clair', "Crevettes séchées (sachet clair)"], ['crevettes-sachet-orange', "Crevettes séchées (sachet orange)"], ['poisson-fume-rondelles', "Poisson fumé en rondelles"], ['etiquette-prix-crevettes', 'Crevettes séchées (étal)'], ['etiquette-prix-poisson-fume', 'Poisson fumé (étal)'], ['etiquette-prix-tilapia', 'Tilapia frais'], ['personnes-poisson-fume-marche', 'Poisson fumé (marché)']]
};
for (const g of LIBRARY_GROUPS) g.photos.push(...(EXTRA[g.cat] || []).map(([f, label]) => ({ url: `/bibliotheque/${f}.jpg`, label })));
LIBRARY_GROUPS.push(G('Huiles et matières grasses', '🛢️', [
  ['huile-vegetale-3-formats', 'Huile végétale (3 formats)'], ['huile-rouge-2-litres', 'Huile rouge (2 L, 1 L, 500 ml)'], ['huiles-pintola-4-formats', 'Huiles pressées (4 formats)'], ['huiles-bidons-arachide-sesame', "Huile d'arachide, sésame et coco (bidons)"], ['huiles-variees-rayon', 'Huiles variées (rayon)'],
  ['marque-huile-laziz', 'Huile végétale'], ['marque-huile-bidons-verts', 'Huile végétale en bidons'], ['marque-huile-rouge-unifresh', 'Huile rouge'], ['marque-huile-rouge-1', 'Huile rouge (bouteilles)'],
  ['marque-huile-rouge-2', 'Huile rouge (petites bouteilles)'], ['marque-huile-rouge-bidons', 'Huile rouge en bidons'], ['marque-huiles-akv', "Huile d'arachide et de coco"],
  ['marque-huiles-nutrioil', "Huile d'arachide et de sésame"], ['marque-huiles-pintola', 'Huiles pressées'], ['marque-huiles-yaka', 'Huiles de sésame, arachide, coco'], ['etiquette-prix-huiles-rayon', 'Huiles (rayon)']]));
export const LIBRARY = LIBRARY_GROUPS.flatMap((g) => g.photos);
