#!/usr/bin/env bash
# Deterministic, runner-local version snapshot. Only the tested SHA gets a public tag.
set -euo pipefail
test "$GITHUB_ACTIONS" = true
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
[[ $VERSION =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
if [[ "$(node -p 'require("./package.json").version')" != "$VERSION" ]]; then
  node tools/atlas/version.mjs "$VERSION"
fi
notes="docs/atlas/release-notes/$VERSION.md"
if [[ ! -e $notes ]]; then
  mkdir -p docs/atlas/release-notes
  {
    printf 'Atlas Wiki %s\n\n' "$VERSION"
    git log -1 --format='%s%n%n%b' HEAD | sed 's/[[:space:]]*$//'
    printf '\n[Source changes](https://github.com/sairamg8/atlas-wiki/commit/%s)\n' "$GITHUB_SHA"
  } > "$notes"
fi
test -s "$notes"
git add -- package.json packages/frontend/apps/{electron,android}/package.json "$notes"
if ! git diff --cached --quiet; then
  git diff --cached --check
  export GIT_AUTHOR_NAME="$(git log -1 --format=%an)"
  export GIT_AUTHOR_EMAIL="$(git log -1 --format=%ae)"
  export GIT_AUTHOR_DATE="$(git log -1 --format=%aI)"
  export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL" GIT_COMMITTER_DATE="$GIT_AUTHOR_DATE"
  snapshot=$(git commit-tree "$(git write-tree)" -p "$GITHUB_SHA" -m "Package Atlas Wiki $VERSION")
  git switch --detach "$snapshot"
fi
