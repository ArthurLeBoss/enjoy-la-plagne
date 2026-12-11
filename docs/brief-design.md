# Brief Claude Design : app saisonniers La Plagne

> Export Markdown du PDF d'origine (7 déc. 2026, Arthur). Les tableaux sont gardés en texte aligné.



## Mission

Concevoir le prototype mobile cliquable d'une web app pour les saisonniers de La Plagne, avec son design system, dans un état assez précis pour que Claude Code le code sans poser de question de design.

Livrables, dans l'ordre.

1. Trois directions visuelles différentes, montrées sur deux écrans clés (liste des
- activités et détail d'une activité), pour que je choisisse.
2. Après mon choix : tous les écrans du tableau « Parcours et écrans » en mobile (390 px),
- avec une version desktop simple de la liste et du détail.
3. Le design system : couleurs, typographie, espacements, composants et leurs états.
4. Les vrais textes en français, avec les clés d'interface prêtes pour une version anglaise.
5. Trois propositions de nom court, lisible en français et en anglais (nom provisoire, pas
- définitif).

Périmètre : la V1. QR code, exploration libre sans compte, compte à la demande, activités avec chat intégré, Q&R et FAQ, page admin.

Hors périmètre. Calendrier de dispos et matching, messages privés, photos et fichiers, notifications par email.

## Contexte et public

L'app sert à rencontrer des gens et à organiser des sorties entre saisonniers de La Plagne, avec un espace de questions-réponses pour les infos pratiques.

Situation d'usage. Un saisonnier arrive, un peu perdu, voit un QR code dans un logement ou une salle de pause, le scanne avec son téléphone, debout, souvent dehors ou entre deux services. Il doit comprendre en quelques secondes ce que l'app lui apporte et trouver une activité ou une réponse en moins d'une minute.

Pourquoi l'app existe. Un groupe Instagram d'environ 200 saisonniers répartis sur tout le domaine : les questions sont posées partout, noyées en quelques minutes, et les messages spam fatiguent tout le monde.

```text
 Profil                                     Part dans l'app

 Saisonnier (cœur de cible)                 Lit, pose des questions, répond, crée et rejoint
                                            des activités

 Vacancier (compte avec dates de            Lit, rejoint des activités, discute dans leur chat ;
 séjour)                                    ne crée rien en V1
```
Zones de la station. Aime 2000, Plagne Centre, Plagne 1800, Plagne Village, Plagne Soleil, Plagne Bellecôte, Belle Plagne. Montchavin, Les Coches, Montalbert et Champagny sont à confirmer. La zone sert de filtre et d'abonnement, jamais de cloison.

Public. Adultes uniquement (case « j'ai 18 ans ou plus » à l'inscription), francophones en majorité, avec une part d'anglophones.

## Direction visuelle

Propose trois directions nettement différentes ; je n'ai pas encore d'identité à imposer. Le choix se fait sur les deux écrans clés.

```text
 Piste               Idée                                           Risque à surveiller

 Pop station         Couleurs vives, formes arrondies, ton          Devenir enfantin ou
                     ludique et social                              bruyant

 Montagne            Contrastes forts, palette glace et blanc       Devenir froid et
 sobre               avec un accent chaud, lecture rapide           administratif

 Affiche de          Aplats, typographie de caractère, esprit       Sacrifier la lisibilité pour le
 station             affiche de vacances à la montagne              style
```
Contraintes d'usage, valables pour toutes les pistes.

- Lisible en plein soleil sur la neige : contrastes élevés, texte de 16 px minimum.
- Utilisable d'une main, parfois avec des gants : cibles tactiles de 44 px minimum, actions principales dans la moitié basse de l'écran.
- Un mode sombre, car beaucoup de gens consultent le soir en soirée.
- Les catégories (ski ou snow, sport, bar, soirée) se reconnaissent à une icône et à un libellé, jamais à la seule couleur.
- Aucune photo nécessaire : l'identité passe par la couleur, la typographie, les icônes et des illustrations simples.
- La carte des zones est un schéma stylisé de la station, pas une carte des pistes ni une reproduction d'un plan officiel.

Crédit. Une mention discrète « créé par Arthur » en pied de page, sans logo ni marque en avant.

## Parcours et écrans

Le parcours type : QR code, accueil, exploration libre des activités et des questions, puis création du compte seulement au moment d'agir (rejoindre, créer, poser une question).
Tout se lit sans compte.

```text
 Écran              But                   Contenu clé                   États à dessiner

 Accueil            Faire comprendre      Promesse en une               Premier passage,
                    l'app en 5            phrase, entrées               visiteur, connecté
                    secondes              Activités, Questions, Ma
                                          zone, aperçu des
                                          activités du jour

 Choix de zone      Cibler ce qui se      Schéma stylisé des            Aucune zone choisie,
                    passe près de soi     zones, toucher une zone       zone choisie
                                          filtre l'app

 Liste des          Trouver une sortie    Filtres catégorie, zone,      Vide, chargement,
 activités                                date, niveau ; cartes         complet, annulé
                                          d'activité

 Détail d'une       Décider et            Titre, lieu, date et heure,   Non inscrit, inscrit,
 activité           rejoindre             places, participants,         liste d'attente,
                                          bouton « Je viens »,          complet, annulé,
                                          accès au chat, lien de        terminé, réservé aux
                                          contact externe               saisonniers

 Chat de            Organiser avec le     Messages texte, saisie,       Salon vide, actif, fermé,
 l'activité         groupe                signalement, message          accès retiré
                                          système d'ouverture

 Créer une          Proposer une          Titre, catégorie, zone et     Erreurs de saisie,
 activité           sortie en 30          lieu public, date et          limite de 3 activités
                    secondes              heure, options (niveau,       atteinte, succès
                                          places, lien externe),
                                          ouverture aux
                                          vacanciers

Écran           But                   Contenu clé                   États à dessiner

Création de     Entrer en 20          Pseudo, zone, statut          Erreur, pseudo déjà
compte          secondes              saisonnier ou vacancier       pris
                                      avec dates, case 18 ans
                                      ou plus, captcha
                                      invisible

Code de         Ne pas perdre son     Code de 3 ou 4 mots,          Affichage, confirmé
récupération    compte                bouton copier,
                                      confirmation « je l'ai noté
                                      », avertissement clair

Retrouver mon   Se reconnecter sur    Saisie du code de             Erreur, trop d'essais
compte          un autre téléphone    récupération

Questions       Retrouver ou poser    Recherche, catégories,        Vide, résultats
                une info              onglets Récentes, Sans
                                      réponse, Résolues

Poser une       Éviter les doublons   Titre avec suggestions        Suggestions affichées,
question                              de questions similaires       aucune, limite du jour
                                      en direct, détail,            atteinte
                                      catégorie, zone

Détail d'une    Lire et répondre      Réponses, bouton « utile      Sans réponse, résolue,
question                              », commentaire sur un         réponses masquées
                                      seul niveau, « marquer
                                      comme résolu », suivre,
                                      signaler

FAQ             Répondre sans         Questions-réponses            Catégorie ouverte,
                poser de question     épinglées par catégorie,      fermée
                                      dépliables

Mon profil      Gérer son compte      Pseudo, zone,                 Saisonnier, vacancier
                                      abonnements, mes              avec dates
                                      activités, langue,
                                      suppression du compte

Compte          Expliquer la          Bandeau et boutons            Bandeau affiché
vacancier       lecture seule         d'action désactivés avec
expiré                                explication

Admin           Modérer en trois      Signalements (masquer,        Aucun signalement,
                boutons               supprimer), bannir,           liste chargée
                                      éditer et épingler la FAQ

 Écran               But                     Contenu clé                    États à dessiner

 Pages légales       Rassurer                Confidentialité en             Une seule version
                                             langage simple,                lisible sur mobile
                                             mentions légales
```

## Composants clés

Le design system couvre au minimum les composants ci-dessous, chacun avec ses états, pour que le code les réutilise tels quels.

```text
 Composant                       À définir

 Carte d'activité                Icône et libellé de catégorie, titre, zone et lieu, date
                                 et heure, places restantes, pastille de messages
                                 non lus ; états complet, annulé, terminé

 Pastille de catégorie           Ski ou snow, sport, bar, soirée, autre ; lisible sans la
                                 couleur

 Bouton principal « Je viens »   Normal, chargement, inscrit, liste d'attente,
                                 désactivé avec raison

 Filtres                         Barre de pastilles défilante, sélecteur de zone,
                                 sélecteur de date ; filtres actifs visibles

 Bulle de chat                   Message propre, message d'autrui, message
                                 système, message masqué, zone de saisie

 Carte de question               Titre, catégorie, zone, nombre de réponses, statut
                                 résolu ou sans réponse

 Réponse                         Auteur, texte, bouton « utile » avec compteur,
                                 réponse choisie comme résolution

 Formulaires                     Champ, erreur, aide, sélecteurs ; création d'activité
                                 pensée pour tenir en 30 secondes

 Bandeaux et messages            Lecture seule, limite atteinte, hors ligne, succès,
                                 avertissement vie privée

 États vides                     Pas d'activité, pas de question, pas de résultat,
                                 avec une action claire qui invite à créer

 Schéma des zones                Zones touchables, zone sélectionnée, zone avec
                                 activités à venir

 Composant                      À définir

 Navigation                     Barre du bas sur mobile (Accueil, Activités,
                                Questions, Profil), bouton « Créer » toujours
                                accessible
```

## Ton, microcopy et langues

Le ton est celui d'un collègue saisonnier : tutoiement, phrases courtes, langage parlé naturel, un peu d'énergie. Pas de jargon, pas de ton institutionnel, pas de formules d'appli génériques.

Règles d'écriture.

- Jamais de tiret long : virgule, deux-points ou point à la place.
- Une idée par phrase, pas de listes de trois adjectifs calibrés, pas de métaphores plaquées.
- Dire honnêtement ce que l'app ne fait pas (pas de récupération de compte sans le code, numéros visibles dans WhatsApp).

Exemples à reprendre ou à améliorer.

```text
 Moment                      Texte

 Accroche d'accueil          Seul·e ce soir ? Trouve ta session.

 Sous-titre                  Les sorties et les bons plans des saisonniers de La
                             Plagne, au même endroit.

 Création de compte          Un pseudo, ta zone, et c'est parti. Pas d'email, pas
                             de numéro.

 Code de récupération        Note bien ce code. C'est le seul moyen de
                             retrouver ton compte si tu changes de téléphone.

 Salon ouvert                Salon ouvert ! Les inscrits le rejoignent en cliquant
                             sur « Je viens ».

 État vide                   Rien de prévu ici pour l'instant. Lance la première
                             sortie !

 Lien externe                Dans un groupe WhatsApp, tout le monde voit les
                             numéros des autres.

 Limite atteinte             Tu as déjà 3 activités en cours. Termine ou annule-
                             en une pour en créer une autre.

 Moment                         Texte

 Compte vacancier expiré        Ton séjour est terminé : tu peux tout consulter,
                                mais plus publier.

 Question en double             Ça ressemble à ces questions. La réponse est
                                peut-être déjà là.
```
Langues. Le français est la langue de référence, avec une version anglaise prévue plus tard. Tous les textes d'interface passent par des clés de traduction, jamais écrits en dur.
Les composants ne fixent pas la largeur des libellés, car l'anglais s'écrit souvent plus long.
Le contenu des utilisateurs n'est pas traduit : chaque message ou question porte un petit tag de langue et peut se filtrer.

## Contraintes

La confidentialité et la modération se voient dans l'interface, pas seulement dans le code :
l'utilisateur doit comprendre ce qui est visible par qui.

Mobile et technique.

- Mobile d'abord (390 px), pensé pour une web app installée sur l'écran d'accueil (PWA), avec une version desktop simple.
- Chargement léger sur un réseau de station parfois faible : pas d'images lourdes, pas d'animations coûteuses.
- Accessibilité niveau WCAG 2.1 AA : contrastes, états de focus visibles, libellés sur tous les champs, cibles tactiles de 44 px.
- Modes clair et sombre.

Confidentialité à faire voir.

- Aucune donnée sensible demandée : ni email, ni numéro, ni âge, ni employeur. Le dire sur l'écran de création de compte.
- La liste des participants et le chat sont visibles des seuls comptes connectés et inscrits.
- Le lieu d'une activité se limite à une zone et à un lieu public ; aucun champ ne suggère d'y mettre une adresse privée.
- Avertissement clair avant un lien externe de type WhatsApp : les numéros y sont visibles.
- Le code de récupération est affiché une fois, avec un avertissement honnête : sans lui, pas de récupération.

Modération visible. Un bouton « Signaler » sur chaque message, réponse et activité ; un retour clair après signalement ; des limites expliquées plutôt que subies (par exemple 3 activités actives).

## Évolutions prévues

Le design de la V1 doit laisser la place aux versions suivantes sans refonte, mais ne dessine aucun de leurs écrans maintenant : ils feront l'objet d'un second brief après le lancement de la V1.

- V1.5, anglais. Prévoir un sélecteur de langue accessible depuis le profil, et des libellés qui supportent un texte plus long.
- V1.5, catégories supplémentaires. La barre de catégories et les filtres doivent accepter plus de pastilles sans changer la mise en page (défilement horizontal, icône générique pour une catégorie sans icône propre).
- V2, calendrier de dispos et suggestions. La barre du bas et le profil doivent pouvoir accueillir une entrée « Dispos », et l'accueil comme la liste d'activités un emplacement discret pour une carte du type « 3 personnes de ton niveau sont libres mardi ».
- V2, passkeys. Les écrans de compte et de reconnexion doivent pouvoir afficher une seconde méthode à côté du code de récupération.

## Critères de réussite et remise

Le travail est réussi quand Claude Code peut construire l'app sans reposer une question de design.

Critères de réussite.

- Un saisonnier qui ouvre l'accueil comprend ce que fait l'app en 5 secondes.
- Créer un compte tient en 20 secondes, créer une activité en 30 secondes, à une main.
- Tous les écrans du tableau existent, avec leurs états.
- Les trois directions visuelles sont comparables sur les mêmes deux écrans, et une seule est retenue pour la suite.
- Les contrastes respectent WCAG 2.1 AA, en clair et en sombre.

Format de remise pour Claude Code.

1. Les écrans nommés comme dans le tableau, mobile et desktop pour la liste et le détail.
2. Les tokens de design (couleurs en clair et en sombre, typographie, espacements,
- rayons) dans un fichier lisible, en variables CSS ou en JSON.
3. L'inventaire des composants avec leurs états.
4. Le fichier des textes français avec leurs clés.

5. Le code HTML et CSS de référence si l'outil sait l'exporter.
6. Une liste « Hypothèses » : quand une info manque, choisis la solution la plus simple,
- note-la là et ne bloque pas.

Première action demandée. Commence par les trois directions visuelles et le nom provisoire. N'enchaîne pas sur le reste avant mon choix.


