# PocketShop

Application e-commerce de démonstration : catalogue, comptes clients, panier et paiement simulé par portefeuille. Les données persistantes sont stockées dans PostgreSQL Neon. Les illustrations du catalogue sont des fichiers SVG locaux servis publiquement depuis `client/public/products`.

## Développement local

1. Installez les dépendances depuis ce dossier :

   ```sh
   npm install
   ```

2. Créez une base PostgreSQL sur Neon, copiez `.env.example` vers `.env`, puis renseignez `DATABASE_URL` et une longue valeur aléatoire pour `JWT_SECRET`.
3. Initialisez les tables et le catalogue :

   ```sh
   npm run db:setup
   ```

4. Depuis la racine `repetion`, lancez les deux serveurs avec `npm run dev`. Le frontend Vite s’affiche sur le port 5173 (ou 5174 si le port est déjà utilisé) et l’API locale écoute sur le port 4000.

La migration charge 20 produits et leurs nouveaux comptes reçoivent un solde virtuel de démonstration de 500 000 F. Aucun paiement réel n’est effectué.

## Déploiement sur Vercel

1. Importez le dépôt dans Vercel et choisissez `pocketshop` comme **Root Directory**.
2. Ajoutez `DATABASE_URL` et `JWT_SECRET` dans les variables d’environnement Vercel pour les environnements nécessaires.
3. Exécutez une fois `npm run db:setup` avec la connexion Neon de production pour créer le schéma et charger les produits.
4. Déployez. `vercel.json` configure la compilation Vite, les fichiers statiques et le routage `/api/*` vers la fonction Vercel.

Les images produits sont incluses dans le dépôt et servies depuis `/products/*.svg`; aucun service d’images externe n’est requis.
