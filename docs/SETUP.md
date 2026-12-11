# Mise en route : les étapes à faire à la main

Claude Code ne crée pas de comptes externes et ne manipule aucun secret. Voici, dans l'ordre du plan,
ce qu'il te reste à faire. Rien ici n'est obligatoire pour tester en local : `VITE_DATA_SOURCE=fake npm run dev`
lance l'app sur les données d'exemple.

## V0 · Aiguilleur
1. Remplir `public/config/links.json` avec les liens `https` des groupes par zone.
2. Choisir le nom de domaine, le poser dans `VITE_SITE_URL` (Vercel), puis imprimer le QR code depuis `/qr`.

## J0 · Vercel
1. Importer le dépôt dans Vercel (framework Vite, détecté via `vercel.json`).
2. Variables d'environnement : copier `.env.example`. En **Production**, ne jamais poser `VITE_DATA_SOURCE=fake`
   ni les drapeaux V1.5 / V2. `VITE_FLAG_V1=true` quand la V0 est utilisée (décision du plan).

## J1 · Supabase (région UE)
1. Créer le projet dans une région européenne (Francfort, Paris, Irlande ou Stockholm).
2. Appliquer les migrations : `npx supabase link --project-ref <ref>` puis `npx supabase db push --remote`.
3. Authentication → Providers : activer **Anonymous sign-ins**. Désactiver les inscriptions par email.
4. Poser `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans Vercel (clé publique, protégée par la RLS).
5. Vérifier les limites de l'offre gratuite (connexions Realtime simultanées, mise en pause après inactivité).
6. Facultatif : lancer les tests de règles contre une base de test Supabase :
   `TEST_DATABASE_URL=postgres://... npm run test:db` (jamais contre la production : les tests créent des données).

## J2 · Turnstile et récupération de compte
1. Cloudflare → Turnstile : créer un site (mode invisible), domaine du site.
2. Supabase → Authentication → Attack Protection : activer le captcha **Turnstile**, coller la clé secrète.
3. Vercel : `VITE_TURNSTILE_SITE_KEY` (clé de site, publique).
4. Déployer la fonction : `npx supabase functions deploy recover --no-verify-jwt`
   puis `npx supabase secrets set ALLOWED_ORIGIN=https://ton-domaine`.
5. **À vérifier une fois** : créer un compte, noter le code, le retrouver dans un autre navigateur.
   Si l'auth refuse le domaine technique `users.enjoy.invalid`, poser `RECOVERY_EMAIL_DOMAIN` (un domaine
   qui t'appartient, sans boîte mail : aucun message n'est jamais envoyé).

## J6 · Premier compte admin
1. Créer ton compte dans l'app (pseudo de ton choix).
2. Supabase → SQL Editor, avec le rôle par défaut (postgres) :
   ```sql
   select set_config('enjoy.system', 'on', false);
   update public.profiles set role = 'admin' where pseudo = 'TON_PSEUDO';
   ```
3. Ensuite, nommer les modérateurs depuis le SQL Editor ou avec `select public.set_role('<id>', 'moderator')`
   en étant connecté comme admin.

## J7 · Notifications push
1. Générer les clés VAPID : `npx web-push generate-vapid-keys`.
2. Vercel : `VITE_VAPID_PUBLIC_KEY` (publique). Supabase : `npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:...`
   (le sujet VAPID est l'adresse de contact de l'éditeur, exigée par les services push ; elle n'est jamais montrée aux utilisateurs).
3. Déployer `npx supabase functions deploy push-dispatch` et planifier son appel chaque minute
   (Supabase → Integrations → Cron, voir le commentaire en tête de `supabase/functions/push-dispatch/index.ts`).
4. Tester sur un Android et sur un iPhone **avec l'app ajoutée à l'écran d'accueil**.

## J8 · Avant la mise en ligne
1. Relire et compléter les mentions légales (`legal.mentions.*` dans `src/i18n/fr.json`) et la politique de confidentialité.
2. Faire valider les réponses de FAQ (les exemples de la démo ne sont pas importés en production).
3. Tester sur de vrais téléphones, surtout un iPhone.
4. Programmer la purge de fin de saison (`select public.season_purge(now() - interval '30 days')` avec le rôle service).

## Bons plans : importer les lieux (lot 2)

1. Remplis `lieux.csv` à la racine (Excel ou LibreOffice, enregistré en CSV UTF-8 ; virgule ou point-virgule acceptés).
   Colonnes : `nom, type, zone, latitude, longitude, description, lien, acces, horaires, horaires_note, tarif_saisonnier, detail_tarif`.
   - `type` : bar, restaurant, magasin, location (ou « location de matériel »), service, point_de_vue (ou « point de vue »), autre.
   - `zone` : identifiant (`centre`, `1800`, `belleplagne`…) ou nom affiché (« Plagne Centre »).
   - `latitude`, `longitude` : clic droit sur le lieu dans Google Maps, puis copier les deux nombres.
   - `horaires` : `lun-ven 08:00-18:00; sam 09:00-19:00; dim ferme`. Plusieurs plages : `12:00-14:30,19:00-23:00`. Une plage qui finit avant de commencer passe minuit (`17:00-02:00`). Vide = horaires inconnus.
   - `tarif_saisonnier` : oui ou non. `detail_tarif` : 80 caractères au plus.
   - Supprime les 5 lignes « (exemple fictif) » avant l'import réel.
2. Lance `npm run import:lieux -- lieux.csv`. En cas d'erreur, le rapport donne la ligne, la colonne et le problème ; rien n'est écrit.
3. Si tout est bon, le fichier `supabase/seed/lieux.sql` est créé : colle-le dans l'éditeur SQL de Supabase et exécute-le.
   Les lieux sont publiés. Un lieu qui existe déjà (même nom, même zone) est mis à jour : tu peux relancer sans créer de doublon.
