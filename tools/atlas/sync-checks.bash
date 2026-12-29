# Sourced by upstream-sync.sh: what a candidate has to pass. Uses its $tools,
# $report and $base, and its fail and sstat.
prefixes() { grep -vE '^\s*(#|$)' "$tools/removed-dirs.txt"; }
# A new upstream consumer must stop the update, not silently restore the crate.
guard_native() {
  local code=0
  git grep -nE '(^|[^[:alnum:]_])affine[-_]common([^[:alnum:]_]|$)|common/native([^[:alnum:]_]|$)' -- \
    Cargo.toml '*/Cargo.toml' '*.rs' "$@" > "$report/native-references.txt" || code=$?
  ((code == 1)) || fail "Review shared native references in $report/native-references.txt"
}
guards() {
  guard_native Cargo.lock
  local removed restored pat why code
  mapfile -t removed < <(prefixes)
  restored=$(git ls-files -- "${removed[@]}")
  [[ -z $restored ]] || fail "Removed area restored: ${restored%%$'\n'*}"
  : > "$report/forbidden.txt"
  while IFS=$'\t' read -r pat why; do
    case "$pat" in ''|'#'*) continue ;; esac
    code=0
    git grep -n -I -E -e "$pat" -- packages/frontend tools/cli \
      ':!**/*.spec.ts' ':!**/*.spec.tsx' ':!**/__tests__/**' \
      ':!packages/frontend/i18n/**' ':!packages/frontend/admin/**' > "$report/matches" || code=$?
    ((code <= 1)) || fail "Pattern search failed: $why"
    awk -F: 'NR==FNR {allow[$0]=1;next} !($1 in allow)' \
      "$tools/forbidden-allow.txt" "$report/matches" >> "$report/forbidden.txt"
  done < "$tools/forbidden.txt"
  [[ ! -s "$report/forbidden.txt" ]] || fail "See $report/forbidden.txt"
  node "$tools/brand.mjs" --check || fail 'Another product name is left. Run node tools/atlas/brand.mjs'
  # Only conflict markers. AFFiNE's generated files have spaces at line ends.
  git -c core.whitespace=-trailing-space,-space-before-tab diff --check "$base" ||
    fail 'Conflict markers are left in a file'
}
check() {
  local name=$1
  shift
  echo "Checking $name"
  sstat step "$name"
  if ! "$@" > "$report/$name.log" 2>&1; then
    if [[ $name == tsc ]]; then
      grep -m10 'error TS' "$report/$name.log" || tail -20 "$report/$name.log"
    else
      tail -20 "$report/$name.log"
    fi
    fail "See $report/$name.log"
  fi
}
verify() {
  sstat step guards
  guards
  check tsc yarn typecheck
  check oxlint yarn lint:ox
  check drive yarn vitest run \
    packages/frontend/apps/android/src/gdrive/native-fetch.spec.ts \
    packages/frontend/tessera-module/src/hooks/useDriveSync.spec.ts \
    packages/frontend/tessera-module/src/hooks/useDriveSyncEffects.spec.ts \
    packages/frontend/tessera-module/src/hooks/useTodosPlatform.spec.ts \
    packages/frontend/core/src/desktop/pages/workspace/trashed-folders.spec.tsx \
    packages/frontend/core/src/modules/canvas/__tests__/template.spec.ts \
    packages/frontend/core/src/components/gdrive-auto-sync \
    packages/common/nbstore/src/telemetry/__tests__/queue.spec.ts \
    packages/common/nbstore/src/impls/gdrive/__tests__ \
    packages/common/nbstore/src/__tests__/sync.spec.ts --maxWorkers=2
  check habits yarn vitest run \
    packages/frontend/core/src/modules/habits/__tests__ \
    packages/frontend/core/src/desktop/pages/workspace/habits \
    packages/frontend/core/src/modules/atlas-update --maxWorkers=2
  check atlas-shared yarn workspace @atlas/shared test
  check todos-core yarn workspace @tessera/core test
  check todos yarn workspace @tessera/module test
  check reminders yarn workspace @affine/electron vitest run \
    test/main/tessera-focus.spec.ts test/main/tessera-reminders.spec.ts \
    test/main/tessera-repeat-reminders.spec.ts test/main/tessera-weekly-reminders.spec.ts \
    test/main/protocol.spec.ts test/main/atlas-update test/main/atlas-upstream.spec.ts
}
