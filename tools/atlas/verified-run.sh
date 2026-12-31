#!/usr/bin/env bash
# Validate a complete suite on this push or on its identical PR head.
set -euo pipefail
event=${1:?expected push or pull_request}
repo="repos/$GITHUB_REPOSITORY"
sha=$GITHUB_SHA
test "$(git rev-parse HEAD)" = "$sha"
case "$event" in
  pull_request)
    # A regular GitHub merge preserves the PR head as its second parent.
    sha=$(git rev-parse --verify --quiet HEAD^2) || exit 1
    test "$(git rev-parse HEAD^{tree})" = "$(git rev-parse HEAD^2^{tree})"
    ;;
  push) ;;
  *) exit 1 ;;
esac

run=$(gh api "$repo/actions/workflows/atlas-test.yml/runs?event=$event&head_sha=$sha&per_page=1" \
  --jq '.workflow_runs[0] | select(.conclusion == "success") | .id')
[[ "$run" =~ ^[0-9]+$ ]]
gh api "$repo/actions/runs/$run/jobs?filter=latest&per_page=100" | jq -e --arg event "$event" '
  (["Release fixtures","Types and lint","Desktop, reminders, editor","Android alarms","Mobile Rust library",
    "Browser sweep (1)","Browser sweep (2)","Browser sweep (3)","Browser sweep (4)","Browser sweep (5)",
    "Browser sweep (6)","Browser sweep (7)","Browser sweep (8)","Browser sweep (9)","Browser sweep (10)",
    "Unit tests (1)","Unit tests (2)","Unit tests (3)","Windows / installer"] | sort) as $required |
  ($event == "push" or any(.jobs[]; .name == "Release fixtures" and
    any(.steps[]; .name == "PR head matches tested tree" and .conclusion == "success"))) and
  ([.jobs[] | select(.conclusion == "success" and .name != "Check for tested merge") | .name] | sort) == $required' >/dev/null
echo "Verified 19 checks from $event run $run at $sha for $GITHUB_SHA"
