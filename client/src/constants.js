export const STATUS = {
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
export const UNITS = ['kg', 'g', 'litre', 'piece', 'sac', 'carton', 'caisse', 'lot'];
export const fmt = (n) => `${Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 4 })} π`;
