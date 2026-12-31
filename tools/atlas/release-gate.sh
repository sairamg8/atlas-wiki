#!/usr/bin/env bash
# Require the main push run for this exact release commit, never just a PR run.
set -euo pipefail
test "$GITHUB_REF" = refs/heads/main
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test "$(node -p 'require("./package.json").version')" = "$VERSION"
test -s "docs/atlas/release-notes/$VERSION.md"
repo="repos/$GITHUB_REPOSITORY"
test "$(gh api "$repo/commits/main" --jq .sha)" = "$GITHUB_SHA"
run=$(gh api "$repo/actions/workflows/atlas-test.yml/runs?event=push&branch=main&head_sha=$GITHUB_SHA" \
  --jq '.workflow_runs[0] | select(.conclusion == "success") | .id')
if [[ -z "$run" ]]; then
  echo "::error::No successful Atlas tests run for main at $GITHUB_SHA"
  exit 1
fi
gh api "$repo/actions/runs/$run/jobs?filter=latest&per_page=100" | jq -e '
  (["Release fixtures","Types and lint","Desktop, reminders, editor","Android alarms","Mobile Rust library",
    "Browser sweep (sync)","Browser sweep (habits)","Browser sweep (todos)",
    "Browser sweep (screens)","Browser sweep (shell)",
    "Unit tests (1)","Unit tests (2)","Unit tests (3)"] | sort) as $required |
  ([.jobs[] | select(.conclusion == "success") | .name] | sort) == $required'
echo "All 13 checks passed in run $run for $GITHUB_SHA"
