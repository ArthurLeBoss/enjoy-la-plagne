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
| 2026-12-07 | J1 | Écritures sensibles par fonctions `security definer` (créer, modifier, annuler une activité, Je viens, sortir, retirer, résoudre, signaler, modérer, bannir, code). Écritures simples (chat, questions, réponses, commentaires, votes, abonnements) par RLS + déclencheurs qui forcent les champs système. | Atomicité (places, liste d'attente) et aucune colonne système modifiable par le client. |
| 2026-12-07 | J1 | Participants visibles des seuls **inscrits** de l'activité (et de la modération), pas de tous les comptes connectés. Les compteurs publics (`going_count`, `waitlist_count`) restent visibles de tous. | Le brief et les maquettes (« Visibles seulement par les inscrits ») sont plus stricts que le tableau du plan. On garde le plus protecteur. |
| 2026-12-07 | J1 | Lien externe rangé dans une table à part (`activity_links`), lisible des seuls inscrits. `activity_has_link()` dit s'il existe sans le révéler. | Une colonne cachée casserait les `select *` de l'API ; une table à part garde une RLS simple. |
| 2026-12-07 | J1 | Vue `authors` (id, pseudo, statut) lisible sans compte pour signer les contenus publics. Vue `members` (pseudo, statut, zone) pour les comptes connectés. La table `profiles` n'est lisible que par son propriétaire et la modération. | Les maquettes affichent « Proposée par marco.bp · saisonnier » aux visiteurs. Dates de séjour, rôle et bannissement restent privés. |
| 2026-12-07 | J1 | **Suppression du compte = tout est effacé** (profil, messages, réponses, activités créées, inscriptions, code, push). Le texte E14 « Tes messages restent, signés compte supprimé » est remplacé. | Critère J2 du plan : « la suppression efface toutes les données du compte ». Plus protecteur que la maquette. **À confirmer par Arthur** (vie privée). |
| 2026-12-07 | J1 | Masquer = le texte part dans `hidden_content` (lisible par la modération seulement), la ligne reste avec `hidden = true` et un texte vide. Démasquer le remet. | « Masquer ne supprime pas » (plan) et les maquettes affichent « Message masqué par la modération » à la place du message. |
| 2026-12-07 | J1 | Masquage automatique à 3 signalements distincts (`reports_auto_hide`). Un compte ne signale qu'une fois le même contenu. | Maquette « Réponse masquée après plusieurs signalements ». Valeur réglable. |
| 2026-12-07 | J1 | Bannir et changer un rôle : admins seulement. Masquer, supprimer, classer : modérateurs et admins. | Tableau Sécurité du plan (« Admins pour le rôle et le bannissement »). |
| 2026-12-07 | J1 | Commentaires sur une réponse : réservés aux saisonniers, et comptés avec les réponses (20 par jour). « Utile » : tout compte qui peut écrire, vacancier compris, jamais sur sa propre réponse. | Un commentaire est une forme de réponse. Voter n'est pas publier. |
| 2026-12-07 | J1 | Compte neuf (3 premières heures) : 1 activité, 2 questions, 5 réponses par jour, 5 messages par minute. Compte normal : 3, 5, 20, 10. Tout est dans `app_settings`. | Plan : « comptes neufs bridés quelques heures ». |
| 2026-12-07 | J1 | Fin d'activité facultative : sans fin, l'activité dure 4 h (`default_duration_hours`). Une activité dure 24 h au plus et commence dans les 60 jours. | Hypothèse de la maquette ; bornes pour éviter les abus. |
| 2026-12-07 | J1 | L'organisateur est inscrit d'office et ne peut pas « quitter » : il annule. Un inscrit retiré (`removed`) ne peut pas revenir. | Maquette « marco.bp · organise » dans la liste et « Accès retiré » dans le chat. |
| 2026-12-07 | J1 | Signaler reste possible pour un vacancier au séjour terminé ; interdit à un compte banni. | Signaler protège les autres, ce n'est pas publier. |
| 2026-12-07 | J1 | Code de récupération : bcrypt coût 10 (`pgcrypto`), tirage sans biais sur 31 caractères, blocage par compte après 5 échecs pendant 15 min. Un pseudo inconnu répond comme un mauvais code. `verify_recovery` n'est exécutable que par `service_role`. | Plan : « algorithme lent et sel par compte », « 5 essais ». |
| 2026-12-07 | J1 | Purge de fin de saison : tous les messages et inscriptions, les activités passées, les comptes membres inactifs depuis la date donnée. Modérateurs et admins gardés. FAQ et questions gardées. | Plan : « messages, inscriptions et comptes inactifs ». |
| 2026-12-07 | J1 | Quotas « par jour » remis à zéro à minuit, heure de Paris. | Ce que comprend un saisonnier en lisant « 5 questions par jour ». |
