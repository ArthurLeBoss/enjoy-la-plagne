# Plan de build Claude Code : app saisonniers La Plagne

> Export Markdown du PDF d'origine (7 déc. 2026, Arthur). Les tableaux sont gardés en texte aligné.



## Objectif et stack

Claude Code construit la V1 de l'app jalon par jalon, à partir du brief de design et de ce plan, et ne s'arrête que sur les étapes qui demandent un accès ou une décision humaine.

Objectif. Une web app mobile (PWA) pour les saisonniers de La Plagne : comptes anonymes, activités avec chat intégré, Q&R et FAQ, page admin. Voir le brief Claude Design pour les écrans.

```text
 Brique                   Choix recommandé                    Pourquoi

 Front                    Vite, React, TypeScript             PWA simple, rapide à charger, pas
                                                              de serveur à gérer côté front

 Style                    Variables CSS issues des tokens     Le HTML et le CSS restent lisibles
                          de design                           et reprenables à la main

 Base et temps réel       Supabase : Postgres, auth           Un seul service pour les comptes,
                          anonyme, RLS, Realtime              les données et le chat

 Hébergement              Région européenne de Supabase       Données dans l'UE, utile pour la
 données                                                      confiance

 Anti-bots                Cloudflare Turnstile                Captcha invisible et gratuit

 Notifications            Web Push (VAPID) via une            Seule voie de notification sans
                          fonction Supabase                   email

 Traductions              react-i18next, fichiers de langue   Les textes ne sont jamais écrits
                          FR puis EN                          en dur

 Déploiement              Vercel                              Déjà utilisé pour d'autres sites
```
Principe d'autonomie. Chaque jalon a des critères d'acceptation vérifiables par des tests.
Claude Code ne passe au jalon suivant que lorsque les tests du jalon courant passent, et il note ses choix et ses hypothèses dans un fichier du dépôt plutôt que de bloquer. Quand le plan d'une version est terminé et que ses tests passent, il enchaîne sur le plan de la version suivante (V0, V1, V1.5, V2, dans cet ordre), les fonctionnalités de V1.5 et de V2 restant derrière des drapeaux désactivés : leur activation en production est une décision humaine.

## Répartition des tâches

L'autonomie a une limite nette : Claude Code code, teste et déploie ; il ne crée pas de comptes externes et ne prend pas de décision légale pour toi.

```text
 Claude Code fait seul                            Reste à faire à la main

 Structurer le dépôt et les conventions           Créer le projet Supabase (région
                                                  européenne) et lui donner les clés

 Écrire le schéma de base et les migrations       Créer le site Turnstile et la clé de
                                                  déploiement Vercel

 Écrire les règles d'accès (RLS) et les tests     Générer les clés de notification push et les
 qui les prouvent                                 stocker en secret

 Coder les écrans à partir des tokens et du       Choisir le nom, le domaine et le texte
 brief de design                                  définitif des pages légales

 Brancher les textes sur les clés de              Relire la politique de confidentialité
 traduction

 Écrire les tests (unitaires, règles d'accès,     Tester sur de vrais téléphones, surtout un
 parcours principaux)                             iPhone

 Mettre en place le déploiement continu           Imprimer et coller le QR code

 Documenter le dépôt et lister les                Semer les premières activités et la FAQ
 hypothèses
```
Rythme conseillé. Un jalon à la fois. À la fin de chaque jalon, Claude Code résume ce qui marche, ce qui est testé et ce qu'il lui faut de toi pour la suite, puis s'arrête si une étape manuelle bloque.

## Modèle de données

Le schéma tient en une quinzaine de tables et ne stocke ni email, ni numéro, ni âge, ni employeur. Les noms ci-dessous guident Claude Code ; il peut les ajuster en notant pourquoi.

```text
 Table                   Champs clés                          Remarques

 zones                   id, nom, regroupement                Liste des zones, modifiable par
                                                              un admin

Table              Champs clés                             Remarques

profiles           id (compte anonyme), pseudo             Pas d'autre donnée personnelle ;
                   unique, zone, statut (saisonnier        la case 18 ans ou plus est validée
                   ou vacancier), dates de séjour,         à l'inscription, sans âge stocké
                   niveau, langue, rôle (membre,
                   modérateur, admin), date de
                   bannissement

recovery_codes     id du compte, empreinte du code,        Le code (8 caractères, alphabet
                   nombre d'essais                         sans caractères ambigus) n'est
                                                           jamais stocké en clair : il est
                                                           haché avec un algorithme lent et
                                                           un sel par compte

activities         id, créateur, titre, catégorie, zone,   L'affichage filtre sur la date ;
                   lieu public, début, fin, places,        aucune suppression avant la
                   niveau, description, lien externe,      purge de fin de saison
                   ouverte aux vacanciers, statut
                   (active ou annulée), fermeture
                   du chat

activity_members   activité, compte, état (inscrit,        Clé unique sur activité et compte
                   liste d'attente, sorti), date

chat_messages      id, activité, auteur, texte de 500      Temps réel ; texte seul
                   caractères maximum, langue,
                   masqué, date

questions          id, auteur, titre, détail, catégorie,   Recherche plein texte pour les
                   zone, langue, statut (ouverte ou        suggestions de doublons
                   résolue), réponse retenue,
                   masquée, date

answers            id, question, auteur, texte,
                   langue, masquée, date

answer_comments    id, réponse, auteur, texte,             Un seul niveau de commentaires
                   masqué, date

answer_votes       réponse, compte                         Un vote « utile » par compte et
                                                           par réponse

faq_items          id, catégorie, question, réponse,       Édition réservée aux admins
                   langue, épinglée, ordre, question
                   d'origine

 Table                   Champs clés                              Remarques

 subscriptions           compte, zone ou catégorie suivie         Abonnements par zone et par
                                                                  catégorie

 push_subscriptions      compte, point de terminaison,            Pour les notifications push
                         clés

 reports                 id, auteur du signalement, type          Alimenté par les boutons «
                         et id de la cible, motif, statut, date   Signaler »

 audit_log               id, acteur, action, cible, date          Actions de modération, pour
                                                                  pouvoir expliquer un
                                                                  bannissement
```
Règles de cycle de vie.

- Une activité dont la fin est passée n'apparaît plus ; son chat se ferme après le délai décidé (quelques heures).
- Un compte vacancier passe en lecture seule après la date de fin de séjour plus un jour de grâce, et le séjour ne peut pas dépasser 3 semaines.
- Une purge de fin de saison supprime les messages, les inscriptions et les comptes inactifs.

## Sécurité et anti-spam

Toutes les règles sont appliquées dans la base (RLS et déclencheurs), jamais seulement dans l'interface : un utilisateur qui contourne le front ne doit rien pouvoir faire de plus.

```text
 Donnée                            Qui lit                            Qui écrit

 Activités, questions,             Tout le monde, sans compte         Compte saisonnier
 réponses, FAQ non                                                    (activités, questions,
 masquées                                                             réponses) ; admin (FAQ)

 Participants d'une activité       Comptes connectés                  Le compte lui-même pour
                                                                      s'inscrire ou sortir

 Chat d'une activité               Les inscrits de cette activité     Les inscrits, tant que le chat
                                                                      est ouvert

 Profils                           Pseudo et zone seulement,          Le compte pour son propre
                                   pour les comptes connectés         profil ; statut et rôle jamais
                                                                      modifiables par lui

 Donnée                         Qui lit                        Qui écrit

 Dates de séjour, rôle,         Le compte lui-même et les      Admins pour le rôle et le
 bannissement                   admins                         bannissement

 Signalements et journal de     Modérateurs et admins          Tout compte pour signaler ;
 modération                                                    modérateurs et admins pour
                                                               traiter

 Codes de récupération et       Personne côté client           Fonctions serveur
 clés push                                                     uniquement
```
Restrictions de statut, côté base.

- Un vacancier ne peut ni créer d'activité ni poster de question ou de réponse ; il peut s'inscrire aux activités ouvertes aux vacanciers et écrire dans leur chat.
- Un vacancier dont le séjour est terminé (plus un jour de grâce) est en lecture seule partout.
- Un compte banni ne peut plus rien écrire.

Limites de départ (valeurs à ajuster). 3 activités actives par compte ; 5 questions et 20 réponses par jour ; un débit maximum de messages de chat par minute ; comptes neufs bridés quelques heures ; 5 essais ratés de code de récupération bloquent temporairement la connexion ; une inscription créant un compte exige la réussite du captcha, vérifiée côté serveur.

Modération. « Masquer » ne supprime pas : le contenu reste en base, invisible, avec une ligne dans le journal. Les actions de modération passent par des fonctions serveur qui vérifient le rôle.

Preuves attendues. Pour chaque règle ci-dessus, un test automatique qui essaie de la violer en tant que visiteur, autre utilisateur, inscrit, vacancier, vacancier expiré, modérateur et compte banni.

## Ordre des versions

Quatre versions, chacune avec son plan : quand les tests d'une version passent, Claude Code enchaîne sur la suivante, mais l'activation en production d'une version se décide selon l'usage constaté.

```text
 Version         Objectif                            Plan                 Point de passage
                                                                          avant activation

 V0              Page simple avec le schéma des      Plan V0 ci-          Aucun : c'est le
 Aiguilleur      zones, les liens et le QR code      dessous, après       premier test d'usage
                                                     J0

 V1              Comptes, activités avec chat,       Jalons J0 à J8       Le site V0 est utilisé
 Lancement       Q&R et FAQ, admin,
                 notifications

 V1.5            Interface en anglais, catégories    Jalons J9 et J10     Les activités vivent
 Ouverture       supplémentaires

 V2 Matching     Calendrier de dispos,               Jalons J11 à J13     L'usage le justifie
                 suggestions de partenaires,
                 passkeys
```
Fonctionnement. Les fonctionnalités de V1.5 et de V2 sont construites derrière des drapeaux de fonctionnalité désactivés en production. Claude Code peut donc tout construire dans l'ordre sans rien exposer à tort ; allumer un drapeau est une décision humaine.

## Plan V0 : aiguilleur

La V0 est une page statique, sans base de données, qui s'appuie sur les fondations du jalon J0 (à faire en premier). Elle devient ensuite l'écran d'accueil de la V1.

```text
 Jalon          Contenu                      Critères d'acceptation       Action humaine
                                                                          avant

 V0 Page        Schéma stylisé des           Chaque zone ouvre son        Fournir les liens de
 aiguilleur     zones touchables, liens      lien ; le QR code scanné     groupes par zone et
                de contact par zone lus      ouvre la page ; changer      le nom de domaine
                dans un fichier de           un lien ne demande pas
                configuration, QR code       de toucher au code ;
                généré pour l'adresse du     aucune donnée
                site, version française      personnelle collectée ni
                                             cookie de suivi
```

## Plan V1 : jalons de build

Neuf jalons, à enchaîner dans l'ordre : chacun se termine par des critères vérifiés par des tests, et la sécurité vient avant les fonctionnalités.

```text
 Jalon              Contenu                     Critères d'acceptation       Action humaine
                                                                             avant

 J0 Fondations      Dépôt, Vite, React,         Le build et les tests        Lier le dépôt à
                    TypeScript, lint et         passent ; la                 Vercel
                    tests, tokens CSS,          prévisualisation est en
                    traductions, manifeste      ligne ; aucun texte
                    PWA, déploiement de         d'interface écrit en dur
                    prévisualisation

 J1 Base et         Schéma, migrations,         Les tests de règles          Créer le projet
 sécurité           zones de départ, règles     passent pour visiteur,       Supabase en région
                    d'accès, déclencheurs       membre, inscrit,             européenne et
                    de limites                  vacancier, vacancier         fournir les clés
                                                expiré, modérateur et
                                                banni

 J2 Comptes         Création anonyme,           Création en moins de         Créer le site
                    pseudo unique, zone,        20 secondes ; le pseudo      Turnstile et fournir
                    statut et dates, 18 ans     et le code récupèrent le     les clés
                    ou plus, captcha, code      compte dans un autre
                    de récupération,            navigateur ; 5 erreurs
                    retrouver son compte,       de suite bloquent
                    profil, suppression du      temporairement la
                    compte                      tentative (valeur de
                                                départ) ; la suppression
                                                efface toutes les
                                                données du compte

 J3 Activités       Liste et filtres, détail,   Parcours complet testé       Aucune
                    création, « Je viens »,     de bout en bout ; une
                    liste d'attente, sortie,    activité passée
                    annulation, « Refaire »,    disparaît de la liste ; la
                    expiration par date,        limite de 3 activités est
                    ouverture aux               refusée côté base
                    vacanciers

 Jalon             Contenu                   Critères d'acceptation       Action humaine
                                                                          avant

 J4 Chat           Salons par activité,      Deux navigateurs             Aucune
                   temps réel, ouverture     échangent en temps
                   et fermeture, retrait     réel ; un non-inscrit ne
                   d'un inscrit,             lit rien ; écrire dans un
                   signalement, pastille     chat fermé est refusé
                   de non lus

 J5 Q&R et FAQ     Questions,                Une question proche          Aucune
                   suggestions de            d'une existante affiche
                   doublons, réponses, «     des suggestions ; les
                   utile », résolu,          limites quotidiennes
                   commentaires à un         sont refusées côté
                   niveau, abonnements,      base
                   onglet « Sans réponse
                   », FAQ

 J6 Modération     Signalements,             Le rôle est vérifié côté     Créer le premier
 et admin          masquer, bannir,          serveur ; un compte          compte admin
                   édition de la FAQ,        banni ne peut plus rien
                   journal                   écrire ; chaque action
                                             est dans le journal

 J7                PWA installable,          Notification reçue sur       Générer les clés
 Notifications     abonnement push,          un Android et sur un         VAPID et les stocker
                   envoi pour le chat, mes   iPhone avec l'app            en secret
                   questions et les          installée ; repli par
                   changements               pastille dans l'app si le
                   d'activité                push est refusé

 J8 Finitions      Pages légales,            Aucun défaut bloquant        Fournir et relire les
                   accessibilité AA, mode    d'accessibilité ; la purge   textes légaux
                   sombre, performance       s'exécute sur des
                   sur réseau lent simulé,   données de test ; le
                   purge de fin de saison,   README permet de
                   export de secours,        tout relancer
                   documentation
```

## Plan V1.5 : ouverture

Cette version ouvre l'app à un public plus large sans changer son cœur. Elle se construit derrière des drapeaux désactivés tant que le point de passage (les activités vivent) n'est pas validé par un humain.

```text
 Jalon                  Contenu                   Critères                   Action humaine
                                                  d'acceptation              avant

 J9 Anglais             Interface                 Un test automatique        Relire la traduction
                        entièrement en            compare le français et     des termes locaux
                        anglais, sélecteur de     l'anglais et ne trouve     (forfait, saisonnier,
                        langue avec               aucune clé                 zones)
                        détection du              manquante ; aucun
                        navigateur et choix       libellé ne déborde
                        mémorisé, FAQ             avec les textes plus
                        traduite, tags de         longs
                        langue filtrables

 J10 Catégories         Catégories                Un admin ajoute une        Choisir les
 supplémentaires        d'activités gérées        catégorie et elle          catégories à
                        par un admin (nom,        apparaît dans les          ajouter
                        icône, ordre, active      filtres et le formulaire
                        ou non), migration        sans modifier le code
                        depuis la liste fixe de   ; les anciennes
                        la V1                     activités gardent leur
                                                  catégorie
```

## Plan V2 : matching

La V2 ajoute les disponibilités et les suggestions. Les données de disponibilité sont les plus sensibles de l'app, donc tout est privé par défaut et visible uniquement par consentement.

```text
 Jalon             Contenu                    Critères                  Action humaine avant
                                              d'acceptation

 J11 Calendrier    Saisie rapide des jours    Les tests de règles       Valider le texte de
 de dispos         libres par semaine,        prouvent qu'une           consentement
                   visibilité en opt-in       personne sans opt-in
                   (privée par défaut),       n'est jamais visible ;
                   vue « qui est libre        les dispos sont
                   mardi » filtrée par        purgées en fin de
                   niveau et par zone         saison

 Jalon            Contenu                     Critères                Action humaine avant
                                              d'acceptation

 J12              Message du type « 3         Les comptes de          Aucune
 Suggestions      personnes de ton            personnes sont
                  niveau sont libres          exacts ; aucune
                  mardi » et bouton qui       suggestion ne révèle
                  préremplit une              l'identité de
                  activité ; simple filtre,   quelqu'un qui n'a pas
                  sans algorithme             accepté d'être
                  complexe                    visible

 J13 Passkeys     Connexion par Face ID       La connexion par        Vérifier que le
                  ou empreinte en plus        passkey fonctionne      fournisseur
                  du code de                  sur un navigateur       d'authentification le
                  récupération,               compatible et le        permet
                  enregistrement              code reste
                  depuis le profil            disponible en
                                              secours
```

## Consignes pour l'agent

Ce bloc est prêt à copier dans un fichier CLAUDE.md à la racine du dépôt. Exporte aussi le brief de design et ce plan en Markdown dans un dossier docs, avec les noms ci-dessous.

# App saisonniers La Plagne : consignes pour Claude Code

## Contexte
Web app mobile (PWA) pour les saisonniers de La Plagne : activités avec chat, Q&R, FAQ. Lire docs/brief-design.md et docs/plan-build.md avant toute tâche.

## Règles de travail
- Travailler version par version (V0, V1, V1.5, V2) et jalon par jalon, dans l'ordre de docs/plan-build.md. Ne pas commencer le jalon suivant tant que les tests du jalon courant ne passent pas.
- Quand le plan d'une version est fini et que ses tests passent, continuer avec le plan de la version suivante, sans attendre. Les fonctionnalités de V1.5 et de V2 restent derrière des drapeaux de fonctionnalité désactivés : ne jamais les activer en production, c'est une décision humaine.
- Une tâche = une branche courte, des commits petits et lisibles.
- Écrire les tests avec le code, pas après. Lancer lint, types et tests avant chaque commit.
- Les hypothèses et décisions vont dans docs/DECISIONS.md : date, choix, raison.

- Ne jamais inventer un fait du plan. Si c'est ambigu, choisir la solution la plus simple et la noter.

## Sécurité (non négociable)
- Les règles d'accès vivent dans la base (RLS et déclencheurs). Le front ne protège rien.
- Ne jamais stocker email, numéro de téléphone, âge ni employeur.
- Aucun secret dans le dépôt. Les clés passent par les variables d'environnement.
- Un test automatique par règle d'accès, pour chaque rôle.

## Code et style
- TypeScript strict. Aucun texte d'interface en dur : tout passe par les clés de traduction.
- Styles par variables CSS issues des tokens de design. Aucune couleur en dur.
- Composants accessibles : libellés, focus visible, cibles de 44 px, contrastes AA.
- Pas de dépendance lourde sans raison notée dans docs/DECISIONS.md.

## Textes
- Tutoiement, phrases courtes, langage naturel. Jamais de tiret long.

## Quand s'arrêter et demander
- Une étape demande un compte, une clé ou un accès externe.
- Une décision touche la vie privée, le légal ou les données personnelles.
- Un test de sécurité échoue et la correction change les règles.
Dans ces cas : résumer l'état, lister ce qui manque, s'arrêter.

## Fin de jalon
Résumer ce qui marche, ce qui est testé, les hypothèses prises et ce qui est attendu de l'humain.

Noms de fichiers à utiliser : docs/brief-design.md pour le brief Claude Design, docs/plan- build.md pour ce plan.

## Points sensibles et décisions

Trois points techniques peuvent faire dérailler le build s'ils sont découverts tard : la récupération de compte sans email, le push sur iPhone et les limites de l'offre gratuite.

Points techniques à valider tôt.

- Récupération de compte sans email. Une session anonyme est liée à un appareil, donc le code de récupération exige un mécanisme serveur pour ouvrir une session ailleurs. Deux voies à comparer au J2, avec un prototype et des tests : une fonction

serveur qui échange le code contre une session, ou un compte classique avec un identifiant technique fictif et le code comme mot de passe. Choisir la plus simple qui passe les tests, et la noter dans DECISIONS.md. Le code fait 8 caractères, se saisit avec le pseudo, les essais sont limités et le code est régénérable depuis le profil.
Push sur iPhone. Les notifications n'arrivent que si l'app est ajoutée à l'écran d'accueil, et l'autorisation se demande après un geste de l'utilisateur. Le repli par pastille dans l'app doit fonctionner seul.
Offre gratuite de Supabase. Vérifier ses limites actuelles (connexions en temps réel, mise en pause en cas d'inactivité) avant le lancement, car un chat qui tombe en pleine soirée ruine la confiance.
Recherche de doublons. La recherche plein texte de Postgres en français suffit au départ.
Confidentialité. Données hébergées dans l'UE, purge de fin de saison, suppression du compte en un geste, politique écrite en langage simple.

Décisions à confirmer avant de lancer Claude Code.

Les notifications push passent en V1 (jalon J7) : un chat sans notification meurt vite.
Le résumé du projet place encore le push en V1.5 et doit être aligné.
Stack Vite, React, TypeScript et Supabase, ou une autre.
Nom de l'app et domaine.
Délai de fermeture du chat après la fin d'une activité.
Liste définitive des zones.
Choix de la direction visuelle, après le travail de Claude Design.


