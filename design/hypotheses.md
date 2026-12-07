# Enjoy · Hypothèses (V1)

Quand une info manquait, j'ai pris la solution la plus simple. À valider ou corriger.

## Identité
- Le design system attaché au projet était vide : l'identité vient de la direction 3a (papier, bleu nuit, rouge affiche, jaune soleil).
- « Enjoy » est un nom provisoire, écrit en texte (pas de logo).
- Une seule police : Archivo (Google Fonts, licence OFL), graisses 400 à 800, largeur normale.
- Icônes au style Lucide (licence ouverte). Le code peut utiliser Lucide directement.
- Mode sombre : suit le réglage du téléphone. Pas d'interrupteur dans le profil en V1.

## Parcours et droits
- Tout se lit sans compte. La création de compte s'ouvre au moment d'agir (Je viens, Créer, Poser, Répondre, Utile), puis ramène à l'action d'origine.
- Vacancier : lit, rejoint des activités et écrit dans leur chat. Il ne crée pas d'activité, ne pose pas de question et ne répond pas. Il ne voit donc pas le bouton Créer.
- Une activité « Réservée aux saisonniers » se lit par tous mais ne se rejoint pas avec un compte vacancier.
- La liste des participants, le chat et le lien externe (WhatsApp) ne sont visibles que par les inscrits connectés.
- Liste d'attente : passage automatique en inscrit quand une place se libère, visible dans l'app. Pas de notification push ni email en V1.
- Le bouton Créer ouvre un choix : une activité ou une question.
- Sur le détail d'une activité, la barre du bas est remplacée par la barre d'action (Je viens).
- Admin : page réservée aux comptes modérateurs, hors de la barre du bas (accès depuis le profil).

## Règles chiffrées
- 3 activités en cours maximum par compte (brief).
- 3 questions par jour maximum.
- Retrouver mon compte : 5 essais, puis 15 minutes d'attente.
- Le chat d'une sortie reste lisible 7 jours après la fin, puis se ferme.
- Une activité sans heure de fin passe « terminée » 4 heures après le début. L'heure de fin des exemples (8h30 à 10h30) suppose un champ « Fin » facultatif dans les options.
- Pseudo : 3 à 20 caractères, unique, visible par tous.
- Code de récupération : 4 mots français courants. Les accents sont tolérés à la saisie (télésiège = telesiege).
- Places : 8 par défaut, de 2 à 30, ou « Sans limite ».

## Contenu
- Les non lus ne sont pas sur la carte de la liste (décision de l'étape 3a). Ils sont sur l'accueil (Tes prochaines sorties), le profil (Mes activités) et le bouton « Ouvrir le chat ».
- Catégories de questions inventées : Logement, Transport, Boulot, Santé, Vie pratique, Bons plans.
- La langue d'un message ou d'une question est celle de l'interface de l'auteur, affichée par un tag FR ou EN. Filtre FR · EN sur la page Questions.
- Les zones à confirmer (Montchavin, Les Coches, Montalbert, Champagny) sont en pointillés sur le schéma. Positions et liaisons indicatives.
- Pseudos, lieux, horaires de navette et entrées de FAQ sont des exemples. Les réponses de FAQ sont à faire valider avant la mise en ligne.
- Mentions légales : éditeur, hébergeur et contact restent à compléter.
- Suppression du compte : les messages restent, signés « compte supprimé ».
- Date fictive des maquettes : lundi 7 décembre.

## Technique
- Desktop à partir de 1024 px. Entre 600 et 1024 px : mise en page mobile centrée, 600 px maximum.
- Hors ligne : la PWA affiche la dernière version chargée, datée, en lecture seule.
- Textes : clés à points dans textes-fr.json. Quand une clé a aussi des sous-clés, sa propre valeur est sous « _ » (ex. account.adult._). Variables entre accolades ({count}). Le pluriel (1 place restante) est à gérer par la bibliothèque i18n.
- Tous les textes font 16 px minimum, sauf la barre d'état du téléphone (gérée par le système).
