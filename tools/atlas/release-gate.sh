#!/usr/bin/env bash
# Verify the current release commit before building and again before publishing.
set -euo pipefail
test "$GITHUB_REF" = refs/heads/main
if [[ "$(git rev-parse HEAD)" != "$GITHUB_SHA" ]]; then
  test "$(git rev-parse HEAD^)" = "$GITHUB_SHA"
  git diff --exit-code "$GITHUB_SHA" HEAD -- . ':!package.json' \
    ':!packages/frontend/apps/electron/package.json' ':!packages/frontend/apps/android/package.json' \
    ":!docs/atlas/release-notes/$VERSION.md"
fi
test "$(node -p 'require("./package.json").version')" = "$VERSION"
test -s "docs/atlas/release-notes/$VERSION.md"
repo="repos/$GITHUB_REPOSITORY"
test "$(gh api "$repo/commits/main" --jq .sha)" = "$GITHUB_SHA"
# A failed or incomplete main run must never be rescued by an older PR.
gh api "$repo/actions/workflows/atlas-test.yml/runs?event=push&branch=main&head_sha=$GITHUB_SHA&per_page=1" |
  jq -e '.workflow_runs[0].conclusion == "success"' >/dev/null
# Verify the unmodified, tested merge, independently of generated release metadata.
git worktree add --detach "$RUNNER_TEMP/atlas-tested" "$GITHUB_SHA"
cd "$RUNNER_TEMP/atlas-tested"
bash tools/atlas/verified-run.sh push || bash tools/atlas/verified-run.sh pull_request
