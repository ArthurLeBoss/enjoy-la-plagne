# Audit de l'interface (étape 2, 8 décembre 2026)

Captures pleine page de 25 écrans (V0 comprise), à **360, 390 et 430 px**, en **clair et en sombre** :
`before/` (avant corrections) et `after/` (après). Ouvrir `index.html` pour les voir côte à côte.
Chaque dossier contient `rapport.json`, les défauts relevés automatiquement par écran.

Refaire l'audit : servir la démo (`npm run build:demo` puis `npx vite preview --outDir dist-demo --port 4173`)
et la V0 (`npx vite build --outDir dist-v0` puis `npx vite preview --outDir dist-v0 --port 4174`), puis
`node scripts/audit.mjs audit/after http://localhost:4173 http://localhost:4174`.

## Contrôles automatiques (scripts/audit.mjs)

Débordement horizontal ; cibles tactiles de moins de 44 px ; chevauchement entre éléments interactifs ;
texte coupé ; libellé court (bouton, lien, onglet) passé sur deux lignes ; élément fixe qui recouvre un titre
ou un bouton ; dernier contenu caché sous la barre du bas ou le bouton Créer.

Résultat : **38 défauts avant, 0 après**.

Note sur les captures : en pleine page, les barres fixes (barre du bas, bouton Créer, barre d'action, saisie
du chat) apparaîtraient au milieu de l'image. Pendant la photo seulement, elles sont remises dans le flux.
Les contrôles, eux, sont faits avant, en conditions réelles.

## Corrigé

| Défaut | Où | Correction |
|---|---|---|
| Le bandeau « Démo », fixe en haut, recouvrait le bouton retour, le titre du chat et les titres d'onglet (38 occurrences relevées) | Tous les écrans de la démo | Bandeau dans le flux, au-dessus de l'en-tête ; l'en-tête ne double pas la marge de l'encoche ; l'écran de chat retire sa hauteur. |
| « Tout voir » coupé sur deux lignes | Accueil connecté (360 px) | Lien des titres de section sur une ligne, le titre se replie à sa place. |
| « Tous niveaux » coupé sur deux lignes dans le sélecteur segmenté | Créer une activité (360 et 390 px) | Niveaux en pastilles qui passent à la ligne, comme les catégories. |
| « Sans réponse » coupé sur deux lignes | Questions (360 px) | Onglets dimensionnés sur leur texte, sans retour à la ligne. |
| « Salut marco.bp » au-dessus de « ENJOY · LA PLAGNE » | Accueil connecté | Ordre de la maquette E01 : surtitre, salutation, titre. |
| Titres des entrées « Activités » et « Questions » à des hauteurs différentes | Accueil | Contenu aligné en haut dans les deux entrées. |
| Icône drapeau collée à « Signaler cette activité » | Détail d'une activité | Espace entre icône et texte sur tous les liens-boutons. |
| Clavier mobile qui peut masquer la saisie du chat (iPhone : la page ne se redimensionne pas) | Chat | L'écran suit la hauteur visible (`visualViewport`, variable `--visual-height`) ; `interactive-widget=resizes-content` pour Android ; le dernier message reste en vue. Test e2e : saisie visible avec une fenêtre réduite à 420 px. |
| Espacements en dur (157 dans le CSS, 36 dans les composants), dont des valeurs hors échelle (6, 10, 13, 14, 22, 26 px) | Partout | Tous ramenés à l'échelle `--space-1` à `--space-9` (4 à 48 px), au palier le plus proche. Hauteurs de barres exprimées avec `--nav-h` et `--fab-h`. Nouveau contrôle `scripts/check-spacing.mjs`, lancé avant chaque commit. |

## Vérifié sans défaut

- Aucun débordement horizontal à 360, 390 et 430 px (aussi en test e2e).
- Cibles tactiles : 44 px minimum partout (cases et interrupteurs : toute la ligne de 44 px est cliquable).
- Zones d'encoche (safe-area) : en-tête, barre du bas, bouton Créer, barre d'action, saisie du chat, feuilles
  et messages flash utilisent `env(safe-area-inset-*)`, avec `viewport-fit=cover`. Chromium n'émule pas
  d'encoche : vérification sur le code, **à confirmer sur un iPhone**.

## Reste à vérifier sur un vrai téléphone

Clavier de l'iPhone dans le chat (le navigateur de test ne simule pas le clavier iOS) et encoche.
