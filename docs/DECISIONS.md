# Décisions et hypothèses

Format : date · jalon · choix · raison. Les plus récentes en bas.

## Incohérences plan / maquettes (relevées à la lecture)

| Date | Sujet | Plan | Maquettes | Choix |
|---|---|---|---|---|
| 2026-12-07 | Code de récupération | 8 caractères, alphabet sans ambiguïté, saisi avec le pseudo | 4 mots français (E08, E09) | **8 caractères**, confirmé par Arthur. E08 affiche le code en 2 blocs de 4. E09 gagne un champ Pseudo. Textes `recovery.*` et `restore.*` réécrits. |
| 2026-12-07 | Questions par jour | 5 questions, 20 réponses (« valeurs à ajuster ») | 3 questions | Limites stockées dans la table `app_settings` (réglables sans migration). Valeurs de départ du plan : 5 questions, 20 réponses. Le texte de limite prend `{count}`. |
| 2026-12-07 | Fermeture du chat | Fermé « quelques heures » après la fin (à décider) | Lisible 7 jours puis fermé | Deux réglages : écriture fermée 12 h après la fin (`chat_write_hours`), lecture possible 7 jours après la fin (`chat_read_days`). À confirmer par Arthur. |
| 2026-12-07 | Notifications | Push Web en V1 (J7) | Hypothèse « pas de push en V1 » | Le plan gagne : push en J7, la pastille dans l'app reste le repli. |
| 2026-12-07 | Activités passées | N'apparaissent plus | État « terminée » sur la carte | La liste et l'accueil cachent les activités finies. L'état « terminée » reste visible dans le détail et dans « Mes activités ». |
| 2026-12-07 | Séjour vacancier | Fin + 1 jour de grâce, 3 semaines maximum | Pas de limite dessinée | Règles du plan appliquées en base. Message d'erreur ajouté (`account.dates.tooLong`). |
| 2026-12-07 | Emplacement de DECISIONS | docs/DECISIONS.md (plan) | DECISIONS.md (consigne de lancement) | docs/DECISIONS.md, comme le CLAUDE.md du plan. |

## Choix pris seul

| Date | Jalon | Choix | Raison |
|---|---|---|---|
| 2026-12-07 | J0 | Dossier `project/` de l'export Claude Design renommé `design/`. Plan et brief exportés en Markdown dans `docs/`. | Consignes du plan et de la session de lancement. |
| 2026-12-07 | J0 | Pas de Docker dans le conteneur : les tests de base tournent sur un Postgres 16 local, avec une couche `tests/db/shim.sql` qui imite Supabase (schéma `auth`, rôles `anon`, `authenticated`, `service_role`, `auth.uid()` lu dans `request.jwt.claims`). | Les règles RLS sont du SQL standard : elles se prouvent sur Postgres pur. Les mêmes migrations s'appliquent telles quelles sur Supabase. |
| 2026-12-07 | J0 | `vite-plugin-pwa` (stratégie injectManifest) pour le manifeste et le service worker. | Évite d'écrire le cache à la main. Dépendance de build seulement, rien dans le bundle client hors Workbox. |
| 2026-12-07 | J0 | Police Archivo auto-hébergée (`@fontsource/archivo`, OFL) au lieu de Google Fonts. Graisses 400 à 800, sous-ensembles latin. | Google Fonts transmet l'adresse IP des visiteurs à Google (sujet RGPD en UE) et ne marche pas hors ligne. |
| 2026-12-07 | J0 | Drapeau `v1` en plus de ceux de V1.5 et V2. Éteint par défaut : le site sert la V0 tant que `VITE_FLAG_V1` n'est pas posé. | Le plan fait dépendre l'activation de la V1 de l'usage de la V0. Décision humaine, comme pour V1.5 et V2. |
| 2026-12-07 | J0 | Contrôle des textes (`npm run check:i18n`) par analyse du JSX avec le compilateur TypeScript : clé absente, texte ou attribut visible en dur, tiret cadratin, et parité FR/EN dès qu'un `en.json` existe. | Critère J0 « aucun texte d'interface écrit en dur » et critère J9 vérifiables par un test. |
| 2026-12-07 | J0 | Pile Supabase locale (PostgREST + auth factice) abandonnée : exécuter un binaire téléchargé est refusé dans cet environnement. Les parcours e2e Playwright tournent sur le front avec une API simulée ; les règles, elles, sont prouvées sur le vrai Postgres. | Sécurité de l'environnement de build. La vérification complète sur Supabase se fait dès que le projet existe (J1, action humaine). |
| 2026-12-07 | V0 | Les liens par zone sont lus à l'exécution dans `public/config/links.json` (sans cache). Seuls les liens `https` passent. Avant d'ouvrir un lien, la feuille E18 « Tu quittes Enjoy » prévient que les numéros sont visibles. | Critère V0 « changer un lien ne demande pas de toucher au code ». Un lien mal saisi ne peut pas exécuter de code. |
| 2026-12-07 | V0 | Pas de maquette pour la V0 : en-tête bleu à crête, schéma des zones E02, carte de la zone choisie, bouton principal. Page `/qr` pour imprimer le QR code de `VITE_SITE_URL`. | Solution la plus simple, faite avec les composants existants. |
| 2026-12-07 | V0 | QR code en noir sur blanc fixe, quel que soit le thème. | Un QR code doit rester lisible par tous les lecteurs ; seule exception aux couleurs par tokens. |
| 2026-12-07 | V0 | La page Confidentialité de la V0 dit seulement que rien n'est collecté. La version complète (E17) s'affiche avec la V1. | Ne pas annoncer des données (pseudo, zone) que la V0 ne garde pas. |
