#!/usr/bin/env bash
# Lance toutes les vérifications ; s'arrête au premier échec (code de sortie non nul).
set -euo pipefail
npm run -s lint
npm run -s typecheck
npm run -s check:i18n
node scripts/check-spacing.mjs
npx vitest run --project unit --reporter=dot
npx vitest run --project db --reporter=dot
