#!/usr/bin/env bash
# Export a clean, history-free AGPL-3.0-only snapshot for the public mirror.
# Usage: tools/atlas/export-public.sh [source-ref] [target-branch]
# Never modifies the working tree, switches branches, or pushes to any remote.
set -euo pipefail

src="${1:-HEAD}"
target="${2:-public-export}"
tree="$(git rev-parse --verify "${src}^{tree}")"
src_sha="$(git rev-parse --verify "${src}^{commit}")"

echo "Checking tree ${tree:0:12} from ${src} (${src_sha:0:12})..."

# 1. Verify forbidden paths are absent from the exported tree.
forbidden_paths="$(
  git ls-tree -r --name-only "$tree" |
    grep -E '^(packages/backend/|packages/common/native/|blocksuite/docs-site/)|Satoshi-.*\.woff2$|(^|/)\.env\.local$' ||
    true
)"
if [[ -n "$forbidden_paths" ]]; then
  echo "export-public: forbidden paths found in ${src}:" >&2
  printf '%s\n' "$forbidden_paths" >&2
  exit 1
fi

# 2. Verify AGPL-3.0-only LICENSE is present and complete.
license_text="$(git show "${tree}:LICENSE")"
if ! grep -Fq 'GNU AFFERO GENERAL PUBLIC LICENSE' <<<"$license_text" ||
  ! grep -Fq 'Version 3, 19 November 2007' <<<"$license_text"; then
  echo "export-public: LICENSE is not AGPL-3.0-only" >&2
  exit 1
fi

# 3. Verify NOTICE exists and is non-empty.
notice_text="$(git show "${tree}:NOTICE")"
if [[ -z "${notice_text//[[:space:]]/}" ]]; then
  echo "export-public: NOTICE is missing or empty" >&2
  exit 1
fi

# 4. Scan exported tree for secrets or personal absolute paths.
secret_hits="$(
  git grep -nE '(/home/sairam|/mnt/Storage|GOCSPX-|AIza[0-9A-Za-z_-]{35}|ghp_|gho_|github_pat_|BEGIN .*PRIVATE KEY)' "$tree" -- ':!tools/atlas/export-public.sh' ||
    true
)"
if [[ -n "$secret_hits" ]]; then
  echo "export-public: secret or personal path matches found:" >&2
  printf '%s\n' "$secret_hits" >&2
  exit 1
fi

# 5. Create orphan root commit (first export) or linear child commit.
if git show-ref --verify --quiet "refs/heads/${target}"; then
  prev_sha="$(git rev-parse "refs/heads/${target}")"
  prev_tree="$(git rev-parse "${prev_sha}^{tree}")"
  if [[ "$prev_tree" == "$tree" ]]; then
    echo "Already up to date: ${target} at ${prev_sha}"
    exit 0
  fi
  new_sha="$(git commit-tree "$tree" -p "$prev_sha" -m "chore: export clean Atlas Wiki snapshot")"
else
  new_sha="$(git commit-tree "$tree" -m "chore: initial clean Atlas Wiki AGPL-3.0-only snapshot")"
fi

git update-ref "refs/heads/${target}" "$new_sha"

# 6. Double-check full history of target branch contains no EE paths.
ee_history="$(git log --oneline "refs/heads/${target}" -- packages/backend packages/common/native || true)"
if [[ -n "$ee_history" ]]; then
  echo "export-public: ERROR — EE paths found in ${target} history:" >&2
  printf '%s\n' "$ee_history" >&2
  exit 1
fi

count="$(git rev-list --count "refs/heads/${target}")"
echo "Exported clean snapshot to refs/heads/${target} (${new_sha}, ${count} commit(s))."
echo "Nothing pushed. When ready, push manually:"
echo "  git push <public-remote> refs/heads/${target}:refs/heads/main"
