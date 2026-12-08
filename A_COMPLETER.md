# À compléter par Arthur

Les pages `/mentions-legales` et `/confidentialite` affichent ces champs **entre crochets, tels quels**, tant qu'ils ne sont pas remplis.
Rien n'a été inventé. Pour remplir : remplacer le texte entre crochets dans `src/i18n/fr.json` **et** `src/i18n/en.json`
(clés `legal.mentions.*` et `legal.privacy.rightsText`), puis `npm run test:all`.

## Mentions légales (`legal.mentions`)

| Champ | Où | Remarque |
|---|---|---|
| `[NOM DE L'ÉDITEUR]` | Éditeur, Propriété intellectuelle | Ton nom (particulier) ou la raison sociale. |
| `[STATUT : particulier, entrepreneur individuel ou société]` | Éditeur | Un particulier peut rester anonyme en ligne s'il donne l'identité de son hébergeur à qui le demande (LCEN, art. 6). Choix à faire, éventuellement avec un conseil. |
| `[ADRESSE]` | Éditeur | Adresse postale de l'éditeur (ou de domiciliation). |
| `[SIRET]` | Éditeur | Seulement si tu édites en tant qu'entreprise ; sinon, retirer la phrase. |
| `[DIRECTEUR DE LA PUBLICATION]` | Directeur de la publication | En général l'éditeur lui-même. |
| `[EMAIL DE CONTACT]` | Contact, Tes droits (mentions et confidentialité) | Une adresse dédiée, qui sert aussi aux demandes d'accès et d'effacement. |
| `[ADRESSE DE VERCEL]`, `[TÉLÉPHONE DE VERCEL]` | Hébergeur | À recopier depuis les pages légales de Vercel (vercel.com/legal), à jour au moment de la mise en ligne. |
| `[RÉGION DU PROJET SUPABASE]` | Base de données | La région choisie à la création du projet (Settings > General), par exemple « Francfort, Allemagne ». Doit être dans l'Union européenne. |

## Confidentialité (`legal.privacy`) : à vérifier, pas à remplir

Ces phrases décrivent le fonctionnement réel du code. Elles restent vraies seulement si :

- la **purge de fin de saison** est bien programmée avec **30 jours** d'inactivité (`select public.season_purge(now() - interval '30 days')`, voir `docs/SETUP.md`). Avec une autre durée, changer « plus de 30 jours » dans `legal.privacy.hostingText` ;
- le **contrôle anti-robot Cloudflare Turnstile** est activé (clé de site et réglage Supabase). Sinon, retirer la phrase dans `legal.privacy.servicesText` ;
- le projet Supabase est bien **dans l'Union européenne**.

## Données des Bons plans et des Idées

- `lieux.csv` : remplacer les 5 lignes « (exemple fictif) » par les vrais lieux, puis `npm run import:lieux -- lieux.csv` (mode d'emploi dans `docs/SETUP.md`).
- `idees.csv` : relire les 21 idées génériques (ton, zones, catégories), puis `npm run import:idees -- idees.csv`.
- Fond de carte OpenFreeMap : relire le choix et ses limites dans `docs/DECISIONS.md` avant d'allumer `VITE_FLAG_BONS_PLANS`.

## Rappel

Les drapeaux `VITE_FLAG_BONS_PLANS` et `VITE_FLAG_IDEES` restent à `false` en production. Les allumer est ta décision.
