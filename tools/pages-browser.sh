#!/usr/bin/env bash
set -euo pipefail

if command -v google-chrome >/dev/null; then
  export CHROME_CHANNEL=chrome
  google-chrome --version
else
  npx playwright install --with-deps --only-shell chromium
fi

# Split at test boundaries, including the large heading and homepage specs.
# Each runner dedicates its CPU to one browser at a time.
npm run test:e2e -- --grep "${CHECKS:?No browser checks selected}" \
  --fully-parallel --workers=1 --shard="${SHARD:-1/1}" --reporter=list
