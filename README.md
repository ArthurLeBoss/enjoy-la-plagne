# Enjoy · La Plagne

Web app mobile (PWA) des saisonniers de La Plagne : sorties avec chat intégré, questions-réponses, FAQ, modération.
Comptes anonymes : un pseudo, une zone, un statut, un code de récupération de 8 caractères. Ni email, ni numéro, ni âge.

Nom provisoire « Enjoy ». Avant toute tâche, lire `CLAUDE.md`, `docs/plan-build.md` et `docs/brief-design.md`.
Les choix faits pendant le build sont dans `docs/DECISIONS.md`, les étapes manuelles dans `docs/SETUP.md`.

## Démarrer en deux minutes

Il faut Node.js 20 ou plus (Windows : `winget install OpenJS.NodeJS.LTS`, puis rouvrir le terminal).

```bash
npm install
npm run demo        # app complète sur les données d'exemple (Windows, Mac, Linux)
npm run demo:full   # idem, avec V1.5 et V2 allumés
npm run dev         # V0 aiguilleur seule
```

Puis ouvrir http://localhost:5173. Pour tester sur un téléphone du même Wi-Fi : `npm run demo -- --host`.

Pour brancher la vraie base : copier `.env.example` en `.env.local`, remplir les clés publiques Supabase
(voir `docs/SETUP.md`), retirer `VITE_DATA_SOURCE`.

## Versions et drapeaux

| Version | Contenu | Drapeau | Par défaut |
|---|---|---|---|
| V0 | Aiguilleur : schéma des zones, liens par zone (`public/config/links.json`), QR code (`/qr`) | (aucun) | servie si V1 est éteinte |
| V1 | Comptes, activités et chat, Q&R et FAQ, admin, notifications | `VITE_FLAG_V1` | éteint |
| V1.5 | Anglais (J9), catégories gérées par un admin (J10) | `VITE_FLAG_V15_ENGLISH`, `VITE_FLAG_V15_CATEGORIES` | **éteint, décision d'Arthur** |
| V2 | Dispos (J11), suggestions (J12), passkeys (J13) | `VITE_FLAG_V2_*` | **éteint, décision d'Arthur** |

Allumer un drapeau en production = poser la variable dans Vercel. Jamais dans le code.

## Vérifier

```bash
npm run test:all    # lint, types, textes (clés, texte en dur, tiret long), tests unitaires et d'écrans, règles en base
npm run test:e2e    # Chromium : parcours complet, accessibilité AA (clair et sombre), 3G lente, hors ligne, desktop
```

- **Règles en base** (`tests/db`) : chaque règle est essayée par visiteur, membre, inscrit, vacancier,
  vacancier expiré, modérateur et banni, sur un vrai Postgres 16 démarré pour l'occasion
  (`/usr/lib/postgresql/16/bin`, ou `PG_BIN`). Une couche `tests/db/shim.sql` imite Supabase (rôles, `auth.uid()`).
  Pour viser une base de test existante : `TEST_DATABASE_URL=postgres://... npm run test:db`.
- **Écrans** (`tests/unit`) : l'app tourne sur l'API en mémoire (`src/data/fakeApi.ts`), horloge figée au
  lundi 7 décembre 16h42, comme les maquettes.
- **E2E** (`tests/e2e`) : version démo construite puis servie par `vite preview`.

## Architecture

```
src/
  app/            Shell (barres, menu Créer, toasts), routes V1
  data/           api.ts (interface), supabaseApi.ts, fakeApi.ts (démo, tests), types
  features/       account, activities, chat, questions, moderation, notifications, zones, home
  ui/             composants portés de design/build/lib.js (boutons, cartes, champs, feuilles, schéma des zones)
  styles/         tokens.css (copie de design/tokens.css), base.css, components.css
  i18n/fr.json    tous les textes (react-i18next, variables entre accolades)
  v0/             page aiguilleur et QR code
  sw.ts           service worker : cache hors ligne, notifications push
supabase/
  migrations/     schéma, RLS, déclencheurs, fonctions (une migration par thème)
  functions/      recover (code de récupération → session), push-dispatch (Web Push)
design/           export Claude Design (maquettes, tokens, textes de référence)
docs/             brief, plan, décisions, mise en route
```

Principes : la sécurité vit dans la base (RLS, déclencheurs, fonctions `security definer`), le front ne protège rien.
Couleurs, tailles et espacements viennent des tokens. Aucun texte d'interface en dur.

## Exploitation

- Changer un lien de groupe (V0) : éditer `public/config/links.json`, redéployer. Le fichier est relu à chaque visite.
- Ajuster une limite (activités, questions, débit du chat, délais) : table `app_settings`, sans migration.
- Export de secours : `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup.mjs`.
- Purge de fin de saison : `select public.season_purge(now() - interval '30 days');` avec le rôle service.
- Icônes PWA : `node scripts/gen-icons.mjs` après modification de `public/icons/icon.svg`.
