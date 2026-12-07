# Enjoy · La Plagne

Web app mobile (PWA) des saisonniers de La Plagne : sorties avec chat, questions-réponses, FAQ.
Nom provisoire « Enjoy ». Lire d'abord `CLAUDE.md`, `docs/plan-build.md` et `docs/brief-design.md`.

## Démarrer

```bash
npm install
cp .env.example .env.local   # remplir les clés publiques
npm run dev                  # http://localhost:5173
```

Sans `VITE_FLAG_V1=true`, le site sert la **V0 aiguilleur** (schéma des zones et liens de groupes).

## Vérifier

```bash
npm run test:all   # lint, types, textes, tests unitaires, tests de règles en base
npm run test:e2e   # parcours dans un vrai navigateur (Playwright)
```

Les tests de base démarrent un Postgres 16 jetable (`/usr/lib/postgresql/16/bin`, ou `PG_BIN`).
Pour viser une base existante : `TEST_DATABASE_URL=postgres://... npm run test:db`.

## Changer les liens de la V0

Éditer `public/config/links.json` (liens `https` seulement). Le fichier est relu à chaque visite :
pas de code à toucher. Sur Vercel, un simple redéploiement du fichier suffit.

## Dossiers

| Dossier | Contenu |
|---|---|
| `design/` | Export Claude Design : maquettes, tokens, textes de référence |
| `docs/` | Brief, plan de build, décisions (`DECISIONS.md`) |
| `src/` | Application (React, TypeScript) |
| `supabase/` | Migrations SQL (schéma, RLS, déclencheurs) et fonctions serveur |
| `tests/` | Tests unitaires, tests de règles en base, parcours e2e |
