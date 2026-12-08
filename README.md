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
