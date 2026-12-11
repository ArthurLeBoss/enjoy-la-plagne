# Audit du lot 2

`node scripts/audit.mjs audit/lot2 http://localhost:4173` sur la démo de test (`npm run build:demo`, drapeaux `bonsPlans` et `idees` allumés) :
30 écrans × 3 largeurs (360, 390, 430 px) × clair et sombre = 180 captures, **0 défaut** détecté (`rapport.json`).
Seules les captures des 6 écrans nouveaux ou modifiés sont gardées ici (`L2-*`).

Défaut trouvé après coup, hors du parcours de l'audit : l'onglet « Lieux » ajoutait un 5e onglet à l'admin, qui débordait de 51 px à 360 px.
Corrigé (rangée d'onglets défilante) et ajouté au test de débordement (`tests/e2e/layout.spec.ts`).

Captures haute définition des écrans livrés : `audit/lot2-captures/`.
Limite : la carte s'affiche sur un fond uni (style local de test), le fond OpenFreeMap étant bloqué par le réseau de l'environnement de build.
