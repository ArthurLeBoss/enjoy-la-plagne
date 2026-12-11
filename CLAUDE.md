# App saisonniers La Plagne : consignes pour Claude Code

## Contexte
Web app mobile (PWA) pour les saisonniers de La Plagne : activités avec chat,
Q&R, FAQ. Lire docs/brief-design.md et docs/plan-build.md avant toute tâche.
Maquettes, tokens et textes de référence : dossier design/ (« Enjoy Ecrans.dc.html »,
« Enjoy Design System.dc.html », build/lib.js, tokens.css, textes-fr.json).

## Règles de travail
- Travailler version par version (V0, V1, V1.5, V2) et jalon par jalon, dans
  l'ordre de docs/plan-build.md. Ne pas commencer le jalon suivant tant que les
  tests du jalon courant ne passent pas.
- Quand le plan d'une version est fini et que ses tests passent, continuer
  avec le plan de la version suivante, sans attendre. Les fonctionnalités de
  V1.5 et de V2 restent derrière des drapeaux de fonctionnalité désactivés : ne
  jamais les activer en production, c'est une décision humaine.
- Une tâche = une branche courte, des commits petits et lisibles.
- Écrire les tests avec le code, pas après. Lancer lint, types et tests avant
  chaque commit (`npm run test:all`).
- Les hypothèses et décisions vont dans docs/DECISIONS.md : date, choix,
  raison.
- Ne jamais inventer un fait du plan. Si c'est ambigu, choisir la solution la
  plus simple et la noter.

## Sécurité (non négociable)
- Les règles d'accès vivent dans la base (RLS et déclencheurs). Le front ne
  protège rien.
- Ne jamais stocker email, numéro de téléphone, âge ni employeur.
- Aucun secret dans le dépôt. Les clés passent par les variables
  d'environnement.
- Un test automatique par règle d'accès, pour chaque rôle (tests/db).

## Code et style
- TypeScript strict. Aucun texte d'interface en dur : tout passe par les clés
  de traduction (src/i18n/fr.json).
- Styles par variables CSS issues des tokens de design. Aucune couleur en
  dur.
- Composants accessibles : libellés, focus visible, cibles de 44 px,
  contrastes AA.
- Pas de dépendance lourde sans raison notée dans docs/DECISIONS.md.

## Textes
- Tutoiement, phrases courtes, langage naturel. Jamais de tiret long.

## Quand s'arrêter et demander
- Une étape demande un compte, une clé ou un accès externe.
- Une décision touche la vie privée, le légal ou les données personnelles.
- Un test de sécurité échoue et la correction change les règles.
Dans ces cas : résumer l'état, lister ce qui manque, s'arrêter.

## Fin de jalon
Résumer ce qui marche, ce qui est testé, les hypothèses prises et ce qui est
attendu de l'humain.
