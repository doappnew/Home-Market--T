# Home Market — Votre marché, au bout des doigts !

Marketplace de produits vivriers, paiement 100 % Pi (SDK + Platform API officiels).

## Structure
- `client/` React + Vite, mobile-first (Pi Browser)
- `server/` Express : auth Pi, catalogue, commandes, paiements, vendeur, admin
- `supabase/schema.sql` base PostgreSQL (RLS activé, accès backend uniquement)

## Mise en route
1. Supabase : créer un projet, exécuter `supabase/schema.sql` dans le SQL Editor.
2. GitHub : pousser ce dossier.
3. Render : nouveau Web Service depuis le dépôt (`render.yaml`), renseigner les variables de `.env.example`.
4. Pi Developer Portal : enregistrer l'app (Self Hosted) avec l'URL Render, créer l'app wallet,
   mettre le texte de validation dans `server/public/validation-key.txt`, créer la clé API.
5. Tester dans le Pi Browser sur Testnet.

## Sécurité
Prix, stock et frais calculés côté serveur ; commande « payée » uniquement après approve/complete
côté serveur ; clés jamais côté navigateur ; rôle relu en base à chaque appel.

## État
Implémenté, compilé : voir la liste dans le message de livraison. Non testé en conditions réelles Pi.

## Test de réception Pi (Testnet, 5 pionniers)
Éteint par défaut. Variables Render : `TEST_RECEIVE_ENABLED=1`, `PI_API_KEY`, `WALLET_PRIVATE_SEED` (phrase secrète
du portefeuille de l'app, saisie uniquement dans Render, jamais dans le code ni dans un chat),
`TEST_RECEIVE_AMOUNT` (0,1 par défaut, plafonné à 1). Réseau fixé sur Pi Testnet.
Migration : `supabase/migration-test-receive.sql`. Tests : `cd server && npm test`.


## Module vivriers (modes de vente, conditionnements, poids variable)

- Migration : `supabase/migration-vivriers.sql` (idempotente, déjà appliquée au projet Supabase).
- 13 modes de vente (kilogramme, gramme, litre, pièce, botte, tas, sachet, filet, panier, sac, carton, caisse, lot), unité de mesure, conditionnements par produit (poids de référence, prix, photo), stock dans l'unité du produit.
- Calculs côté serveur uniquement (`server/pricing.js`, testé) : prix unitaire × quantité, conversions g/kg et ml/litre, promotions, stock consommé.
- Prix : historique (`price_history`), validité, actualisation groupée ± %. Le prix appliqué est copié dans la ligne de commande (aucune modification rétroactive).
- Poids variable : commande en « demande_poids » → le vendeur pèse (`/api/seller/order-items/:id/weigh`) → « montant_propose » → le client accepte → seulement alors « en_attente_paiement » et paiement Pi. Aucun paiement sur un montant approximatif.
- Photos : envoi vers le bucket Supabase `product-images` (`/api/uploads`) ou bibliothèque `client/public/bibliotheque/`.
