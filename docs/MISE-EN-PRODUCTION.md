# Mise en production, pas à pas

Ce guide part de zéro : aucun compte Supabase, Vercel ni Cloudflare. Compte une demi-journée.
Chaque étape dit **où** aller, **quoi** faire et **comment vérifier** que c'est bon.
Les commandes sont pour PowerShell, dans le dossier du projet (`enjoy-la-plagne-git`).

> **Règle d'or des secrets.** Certaines valeurs sont secrètes : mot de passe de la base, clé `service_role`,
> clé secrète Turnstile, clé privée VAPID. Range-les dans un gestionnaire de mots de passe.
> Ne les mets jamais dans le dépôt, dans un fichier `.env` commité, dans Vercel, ni dans un message.
> Les seules clés qui vont dans Vercel sont **publiques** (elles commencent par `VITE_`).

Ce qui est mis en ligne : la **V1** (activités, chat, questions, FAQ, modération, notifications).
Les drapeaux V1.5, V2, Bons plans et Idées restent éteints : les allumer est une décision à part.

---

## Le circuit choisi : tester en local, puis mettre en ligne

Une seule production (`main`, ton domaine, un projet Supabase). Pas de préproduction pour l'instant.

**Le circuit d'une nouveauté :**
1. Le travail se fait sur une branche ; les tests automatiques passent (règles de sécurité sur une vraie base PostgreSQL, parcours dans un navigateur).
2. Tu testes en local :
   - `npm run demo:full` sur ton ordinateur (toutes les fonctionnalités, données d'exemple en mémoire) ;
   - `npm run demo:phone` pour ton téléphone : ouvre l'adresse `http://192.168.x.x:5173` affichée (`Network`), sur le même wifi.
     Sans https, le téléphone refuse la géolocalisation et les notifications ; tout le reste marche.
3. C'est bon : pull request vers `main`, que tu relis et fusionnes. Vercel met en ligne tout seul.
4. **La nouveauté arrive cachée** : son drapeau reste éteint en production. Tu l'allumes dans Vercel quand tu veux
   (Settings → Environment Variables, puis Redeploy), et tu l'éteins de la même façon si quelque chose cloche.
5. **Si la base change** (nouveau fichier dans `supabase/migrations`), c'est annoncé dans la pull request.
   Avant `npx supabase db push --remote`, vérifie qu'une sauvegarde récente existe (Database → Backups, automatique avec l'offre Pro).

**Ce que le local ne teste pas** : vrais comptes et « Retrouver mon compte », chat en direct entre deux téléphones,
anti-robot, notifications push, migration appliquée au vrai projet. D'où la liste de vérifications de l'étape 7 au premier lancement,
et la prudence sur les migrations.

---

## Étape 0 · Avant de commencer

1. **Le code de production doit être sur `main`.** Aujourd'hui `main` ne contient que les maquettes ;
   tout le travail est sur `claude/lot-2` (qui contient aussi `claude/build-v1`). Vercel déploie `main`.
   Il faut donc fusionner la branche de travail dans `main` (une pull request sur GitHub).
2. **Mettre à jour les dépendances signalées par `npm install`** (6 alertes dans des dépendances de production).
   À faire sur une branche, tests verts, avant la fusion.
3. **Remplir `A_COMPLETER.md`** : les mentions légales sont une obligation dès que le site est public.
   Tant qu'un champ est entre crochets, il s'affiche tel quel.
4. **Choisir le nom de domaine.** Tu peux démarrer avec l'adresse gratuite de Vercel (`xxx.vercel.app`)
   et brancher ton domaine à l'étape 5. Dans ce guide, `<DOMAINE>` désigne l'adresse finale (sans `https://`).
5. Préparer une fiche « Enjoy production » dans ton gestionnaire de mots de passe, pour noter au fil de l'eau :

| Valeur | Secrète ? | Sert à |
|---|---|---|
| Mot de passe de la base Supabase | **oui** | `supabase db push` |
| Référence du projet (`abcd...`) | non | commandes `supabase` |
| URL du projet (`https://<ref>.supabase.co`) | non | Vercel |
| Clé `anon` (publique) | non | Vercel |
| Clé `service_role` | **oui** | tâche planifiée des notifications, sauvegarde |
| Clé de site Turnstile | non | Vercel |
| Clé secrète Turnstile | **oui** | Supabase |
| Clé publique VAPID | non | Vercel et Supabase |
| Clé privée VAPID | **oui** | Supabase |

---

## Étape 1 · Supabase (base de données et comptes)

**1.1 Créer le projet**
- supabase.com → crée un compte → **New project**.
- Région : **Europe** (Paris ou Francfort). Elle doit être dans l'Union européenne : c'est écrit dans la page Confidentialité.
- Mot de passe de la base : génère-le avec ton gestionnaire, note-le.
- Note la **région** choisie : elle va dans `[RÉGION DU PROJET SUPABASE]` (`A_COMPLETER.md`).

**1.2 Récupérer les clés**
- Project Settings → API (ou « API Keys ») : note l'**URL**, la clé **anon** et la clé **service_role** (secrète).
- La **référence** du projet est le morceau `abcd...` de l'URL.

**1.3 Créer les tables (migrations)**
```powershell
npx supabase login
npx supabase link --project-ref <REF>
npx supabase db push --remote
```
- `login` ouvre le navigateur ; `link` demande le mot de passe de la base ; `db push --remote` applique les 11 fichiers de `supabase/migrations`.
- **`--remote` est indispensable** : depuis la version 3 du CLI Supabase, `db push` vise par défaut une base locale (Docker).
  Sans lui, tu obtiens « failed to connect to postgres … 127.0.0.1:54322 ». Les commandes `functions deploy` et `secrets set` visent déjà le projet lié.
- **Vérifier** : Table Editor → tu dois voir `profiles`, `activities`, `chat_messages`, `questions`, `lieux`, `idees`…
- Les migrations ont été testées sur PostgreSQL 16, pas encore sur un vrai projet Supabase.
  Si `db push` s'arrête sur une erreur, copie le message complet : c'est à corriger avant d'aller plus loin.

**1.4 Réglages des comptes (Authentication)**
- Sign In / Providers : active **Anonymous sign-ins** (« Allow anonymous sign-ins »).
- Fournisseur **Email** : désactive les inscriptions par email. Laisse le réglage général « Allow new users to sign up » **activé** :
  les comptes anonymes en ont besoin. C'est la configuration décrite dans `supabase/config.toml`.
- **Site URL : plus tard.** Tu n'as pas encore d'adresse : on la règle à l'étape 4.4, une fois le site en ligne sur Vercel.
  Emplacement : Authentication → section **Configuration** → **URL Configuration** → champ **Site URL**.

**1.5 Temps réel (chat)**
- Database → Publications → `supabase_realtime` : la table `chat_messages` doit y être (la migration l'ajoute).

**1.6 Offre**
- L'offre gratuite met le projet en pause après une période sans activité et limite les connexions temps réel.
  Vérifie les conditions du moment sur supabase.com/pricing. Pour une saison entière en production, l'offre payante évite la pause.

---

## Étape 2 · Cloudflare Turnstile (anti-robot à la création de compte)

1. dash.cloudflare.com → crée un compte → **Turnstile** → **Add widget**.
2. Nom : Enjoy. Domaines (hostnames) : `<DOMAINE>` et, si tu commences avec, `xxx.vercel.app`. Mode : **Invisible**.
3. Note la **clé de site** (publique) et la **clé secrète**.
4. Supabase → Authentication → **Attack Protection** → active la protection captcha, fournisseur **Turnstile**, colle la **clé secrète**.

---

## Étape 3 · Fonctions serveur Supabase

**3.1 Retrouver son compte (`recover`)**
```powershell
npx supabase functions deploy recover --no-verify-jwt
npx supabase secrets set ALLOWED_ORIGIN=https://<DOMAINE>
```
- `ALLOWED_ORIGIN` : l'adresse exacte du site. À remettre à jour si tu changes de domaine.

**3.2 Notifications push (`push-dispatch`)**
```powershell
npx web-push generate-vapid-keys
npx supabase secrets set VAPID_PUBLIC_KEY=<PUBLIQUE> VAPID_PRIVATE_KEY=<PRIVÉE> VAPID_SUBJECT=mailto:<EMAIL DE CONTACT>
npx supabase functions deploy push-dispatch
```
- `VAPID_SUBJECT` : l'adresse de contact de l'éditeur, exigée par les services push. Elle n'est jamais montrée aux utilisateurs.
- **Planifier l'envoi chaque minute.**
  1. Integrations → **Cron** : active-le, ainsi que l'extension **pg_net** (Database → Extensions).
  2. Range la clé `service_role` dans le coffre de Supabase plutôt qu'en clair dans la tâche. Dans le SQL Editor :
     ```sql
     select vault.create_secret('<SERVICE_ROLE_KEY>', 'service_role_key');
     select cron.schedule('push-dispatch', '* * * * *', $$
       select net.http_post(
         url := 'https://<REF>.supabase.co/functions/v1/push-dispatch',
         headers := jsonb_build_object('Authorization', 'Bearer ' ||
           (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'))
       ) $$);
     ```
  3. **Vérifier** : Integrations → Cron → historique des exécutions. Une ligne par minute, sans erreur.

**3.3 Passkeys (`passkey`)** : inutile pour l'instant (drapeau V2 éteint). Ne pas déployer.

---

## Étape 4 · Vercel (le site)

**4.1 Importer le projet**
- vercel.com → connecte-toi avec GitHub → **Add New → Project** → choisis `enjoy-la-plagne`.
- Framework : **Vite** (détecté grâce à `vercel.json`). Branche de production : **main**.

**4.2 Variables d'environnement** (Settings → Environment Variables, environnement **Production**)

| Nom | Valeur |
|---|---|
| `VITE_SITE_URL` | `https://<DOMAINE>` |
| `VITE_SUPABASE_URL` | URL du projet Supabase |
| `VITE_SUPABASE_ANON_KEY` | clé **anon** (jamais la `service_role`) |
| `VITE_TURNSTILE_SITE_KEY` | clé de **site** Turnstile |
| `VITE_VAPID_PUBLIC_KEY` | clé **publique** VAPID |
| `VITE_FLAG_V1` | `true` |

- **Ne pose pas** `VITE_DATA_SOURCE` (sinon le site tourne sur les données de démo).
- Ne pose aucun autre drapeau `VITE_FLAG_...` : absents, ils sont éteints.
- Les variables `VITE_` sont lues **au moment du build** : après toute modification, refais un déploiement (Deployments → Redeploy).

**4.3 Déployer** : Deploy. **Vérifier** : l'adresse `xxx.vercel.app` affiche l'accueil, **sans** bandeau jaune « Démo ».

**4.4 Donner l'adresse du site à Supabase**
- Supabase → Authentication → **URL Configuration** → **Site URL** : `https://xxx.vercel.app` (l'adresse affichée par Vercel), puis Save.
- Tu la remplaceras par ton domaine à l'étape 5.

---

## Étape 5 · Le nom de domaine

1. Vercel → Settings → **Domains** → ajoute `<DOMAINE>`. Vercel affiche les enregistrements DNS à créer chez ton registraire.
2. Une fois le domaine actif (cadenas https), mets l'adresse finale partout où elle apparaît :
   - Vercel : `VITE_SITE_URL`, puis **Redeploy** ;
   - Supabase : Authentication → URL Configuration → **Site URL** ;
   - Supabase : `npx supabase secrets set ALLOWED_ORIGIN=https://<DOMAINE>` ;
   - Cloudflare Turnstile : hostname du widget.

---

## Étape 6 · Ton compte admin et le contenu

1. Sur le site en ligne, crée ton compte (pseudo de ton choix). **Note le code de récupération.**
2. Supabase → SQL Editor :
   ```sql
   select set_config('enjoy.system', 'on', false);
   update public.profiles set role = 'admin' where pseudo = 'TON_PSEUDO';
   ```
3. Recharge l'app : l'entrée **Modération** apparaît dans ton profil.
4. **FAQ** : la production démarre vide (les exemples de la démo ne sont pas importés). Ajoute les vraies questions depuis Modération → FAQ.
5. **Liens des groupes (aiguilleur V0)** : remplis `public/config/links.json`, commite sur `main`.
6. **Modérateurs** : `select public.set_role('<id du profil>', 'moderator');` connecté comme admin, ou depuis le SQL Editor.
7. Plus tard, avec les Bons plans : `npm run import:lieux` et `npm run import:idees`, puis le SQL produit dans le SQL Editor.

---

## Étape 7 · Vérifications avant d'ouvrir au public

Avec **deux vrais téléphones**, dont un iPhone :

- [ ] Créer un compte sur le téléphone A (le contrôle anti-robot passe sans rien demander).
- [ ] Noter le code, puis **Retrouver mon compte** dans un autre navigateur. Si ça échoue, voir la note `RECOVERY_EMAIL_DOMAIN` dans `docs/SETUP.md` (J2).
- [ ] Créer une activité sur A, la rejoindre sur B, échanger dans le chat : les messages arrivent sans recharger.
- [ ] Activer les notifications sur Android, puis sur iPhone **après avoir ajouté l'app à l'écran d'accueil** ; vérifier qu'une notification arrive.
- [ ] Poser une question, y répondre, signaler un contenu ; le masquer depuis Modération.
- [ ] Un compte vacancier ne peut pas créer d'activité.
- [ ] Mentions légales et Confidentialité : **plus aucun crochet**.
- [ ] Couper le réseau : le bandeau hors ligne s'affiche, l'app reste lisible.

---

## Plus tard (facultatif) : une préproduction

Utile si l'app grossit ou si une migration de base est lourde. Principe : une branche `preprod`, une adresse `preprod.<DOMAINE>`,
un **second projet Supabase** (base séparée), les drapeaux à tester allumés. Les données ne passent pas d'un environnement à l'autre.

Mêmes étapes que la prod, avec ces différences :

1. **Branche** : sur GitHub, crée la branche `preprod` à partir de `main` (ou de la branche à tester).
2. **Supabase** : un **second projet**, `enjoy-preprod`, en région UE, avec son propre mot de passe et ses propres clés.
   Range-les dans une fiche « Enjoy préprod », séparée de la prod. L'offre gratuite accepte un nombre limité de projets actifs : vérifie-le sur supabase.com/pricing.
   - Migrations : `npx supabase link --project-ref <REF PREPROD>` puis `npx supabase db push --remote`.
   - Réglages d'authentification, fonctions `recover` et `push-dispatch`, tâche planifiée : comme en prod, avec `ALLOWED_ORIGIN=https://preprod.<DOMAINE>`.
   - Clés VAPID : génère une seconde paire pour la préprod.
3. **Turnstile** : ajoute `preprod.<DOMAINE>` aux domaines du même widget (une seule clé de site suffit).
4. **Vercel**, dans le **même projet** :
   - Settings → Domains → ajoute `preprod.<DOMAINE>` et rattache-le à la branche **`preprod`** (champ « Git Branch »).
   - Settings → Environment Variables : crée les variables pour l'environnement **Preview**, limitées à la branche `preprod` :
     les valeurs du projet **enjoy-preprod**, `VITE_SITE_URL=https://preprod.<DOMAINE>`, `VITE_FLAG_V1=true`,
     et les drapeaux à tester à `true` (`VITE_FLAG_BONS_PLANS`, `VITE_FLAG_IDEES`…).
   - Settings → **Deployment Protection** : vérifie que la préprod n'est pas ouverte à tout le monde
     (protection Vercel ou mot de passe, selon ton offre).
5. **Ton compte admin** : crée-le sur `preprod.<DOMAINE>`, puis la requête SQL de l'étape 6 dans le projet `enjoy-preprod`.

**Avant chaque `npx supabase db push --remote`, vérifie sur quelle base tu es branché** :
`npx supabase projects list` marque le projet lié. Lier la prod par erreur appliquerait une migration non testée.

---

## Pendant et après la saison

- **Sauvegarde** des contenus publics (zones, FAQ, réglages, questions, réponses ; sans données de compte) :
  ```powershell
  $env:SUPABASE_URL="https://<REF>.supabase.co"; $env:SUPABASE_SERVICE_ROLE_KEY="<SERVICE_ROLE_KEY>"; node scripts/backup.mjs
  ```
  Ferme le terminal ensuite (la clé reste dans la session). Les lieux et idées ne sont pas dans cet export : leur source est `lieux.csv` et `idees.csv`.
- **Fin de saison**, dans le SQL Editor : `select public.season_purge(now() - interval '30 days');`
  Garde 30 jours : c'est la durée écrite dans la page Confidentialité.
- **Allumer une fonctionnalité** (Bons plans, Idées, V1.5, V2) : poser son drapeau à `true` dans Vercel, puis Redeploy.
  À essayer d'abord sur un déploiement de prévisualisation.
