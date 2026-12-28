# Épingle

Gestion de budget en tableau d'épingles. Chaque budget est une image : sa couleur se vide quand on dépense.
Les données restent sur l'appareil, sans compte. Une copie chiffrée passe en ligne seulement si on relie plusieurs appareils.

React, Vite, TypeScript, Tailwind, Zustand, PWA, Electron.

## Développer

    pnpm install
    pnpm dev        # http://localhost:3000
    pnpm test
    pnpm build

## Windows

    pnpm dist:win   # installateur .exe dans release/

## iPhone et iPad (gratuit, sans App Store)

1. Mettre `dist/` en ligne en HTTPS : GitHub Pages (`web.yml`, choisir « GitHub Actions » dans Settings > Pages) ou un hébergeur gratuit.
2. Ouvrir l'adresse dans Safari, Partager, « Sur l'écran d'accueil ». L'app marche ensuite hors ligne.

## Mac

- Le plus simple : ouvrir la même adresse dans Safari, Fichier, « Ajouter au Dock ».
- Le `.dmg` : il se fabrique sur un Mac (`pnpm dist:mac`) ou avec le workflow `desktop.yml`.
  L'app n'est pas notariée par Apple. Au premier lancement : Réglages Système > Confidentialité et sécurité > Ouvrir quand même.

## Données

Chaque appareil a ses propres données. Réglages > Relier mes appareils les garde identiques, avec un code à 6 caractères valable 10 minutes. Le service en ligne (Supabase) s'installe avec `supabase/coffre.sql`, son adresse va dans `src/sync-config.ts`.

Sans relier, Réglages > Sauvegarder puis Restaurer permet de les transférer.
