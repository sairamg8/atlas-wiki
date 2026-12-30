#!/usr/bin/env bash
# Every check of the code. Without a name: all of them, and the first problem ends it.
#   tools/atlas/all-tests.sh [types|lint|desktop|todos|editor|unit [1/3]]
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
  desktop) yarn vitest --run --root packages/frontend/apps/electron ;;
  todos)
    yarn workspace @tessera/core test
    yarn workspace @atlas/shared test
    yarn workspace @tessera/module test
    ;;
  editor)
    cd blocksuite/affine/all
    yarn vitest --run \
      src/__tests__/section-keymap.unit.spec.ts \
      src/__tests__/update-block-align.unit.spec.ts \
      src/__tests__/adapters/markdown-copy.unit.spec.ts \
      src/__tests__/adapters/markdown-paste.unit.spec.ts \
      src/__tests__/database \
      src/__tests__/edgeless \
      src/__tests__/utils/resource-arrives.unit.spec.ts \
      src/__tests__/utils/typed-link.unit.spec.ts \
      src/__tests__/utils/escape-closes.unit.spec.ts \
      src/__tests__/utils/linked-query.unit.spec.ts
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
