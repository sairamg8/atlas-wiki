#!/usr/bin/env bash
# Every check of the code. Without a name: all of them, and the first problem ends it.
#   tools/atlas/all-tests.sh [types|lint|desktop|todos|editor|unit [1/3]|browser]
set -euo pipefail
cd "$(dirname "$0")/../.."
case ${1:-all} in
  all)
    for part in types lint desktop todos editor unit; do
      echo "== $part"
      "$0" "$part"
    done
    ;;
  types) yarn tsc -b tsconfig.json ;;
  lint) yarn lint:ox ;;
  desktop)
    yarn workspace @affine/native test
    yarn vitest --run --root packages/frontend/apps/electron
    ;;
  todos)
    yarn workspace @tessera/core test
    yarn workspace @atlas/shared test
    yarn workspace @tessera/module test
    ;;
  editor)
    for part in affine/all affine/blocks/surface affine/data-view affine/ext-loader \
      affine/gfx/connector affine/gfx/group affine/gfx/pointer affine/shared \
      framework/global framework/store framework/sync; do
      (cd "blocksuite/$part" && yarn vitest --run)
    done
    ;;
  # Not in "all": it needs `yarn playwright install chromium-headless-shell` once.
  browser)
    for part in affine/blocks/bookmark affine/blocks/image affine/inlines/footnote \
      framework/std integration-test; do
      (cd "blocksuite/$part" && yarn vitest --run --project '*chromium*' \
        --browser.isolate="$([ $part = framework/std ] && echo true || echo false)")
    done
    ;;
  # The previews of Typst and Mermaid need a browser, see atlas-test.yml.
  unit)
    yarn vitest --run packages/ --project '!@affine/electron' \
      --exclude '**/*-preview.integration.spec.ts' ${2:+--shard="$2"}
    ;;
  *)
    echo "Unknown part: $1" >&2
    exit 1
    ;;
esac
