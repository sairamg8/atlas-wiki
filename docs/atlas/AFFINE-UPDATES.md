# Checking AFFiNE updates for standalone Atlas Wiki

Start here when asked to check AFFiNE, BlockSuite or editor updates. Atlas Wiki
ships its own complete versions. An AFFiNE release is a source of potential
fixes. It does not determine the Atlas version or authorize changing the app.

## Requests you can give a future assistant

> Check AFFiNE updates since our last review. Read docs/atlas/AFFINE-UPDATES.md.
> Report relevant fixes, risks and evidence. Leave my files and branches alone.

> Assess AFFiNE tag [tag] for [bug or feature]. Show what Atlas already has,
> which files would change and how to prove the fix. Stop before editing.

> Port only [approved fix] into Atlas Wiki. Preserve Atlas behavior, add a
> regression test and report remaining checks. Do not push or release.

A check ends with a report. A request to update the whole core needs a scoped
proposal first. Confirm which capabilities to adopt before changing code.
Keep publishing, installing, signing and sending changes to a remote separate
from review. Never add an in-app AFFiNE version selector as part of a port.

## Establish what is installed in the source tree

Run these read-only commands from the standalone checkout.

```sh
git remote get-url origin
git status -sb
git rev-parse HEAD
git log -5 --oneline
git log --oneline --grep='AFFiNE port' --grep='AFFiNE review'
git grep -nE 'blocksuite/|patch:yjs' -- package.json
```

Expect `sairamg8/atlas-wiki`. Stop if this is the legacy fork or another
project. Keep unrelated edits intact. Report the checked commit and whether
local edits affect the assessment. Check the current default branch on GitHub
and name any difference from the local baseline. Do not pull during a check.

Atlas contains source workspaces under `blocksuite/` and `packages/`.
Internal package names such as `@affine/core` can refer to local code.
Inspect the relevant package manifests, workspace references, root resolutions,
Yarn patches and lockfiles before proposing any dependency update. Updating a
published package alone cannot replace this source tree.

**Starting reference.** The predecessor's last recorded stable AFFiNE merge
used [v0.27.5](https://github.com/toeverything/AFFiNE/tree/c74befc12203a9655b3317c75fb497005a045254)
at `c74befc12203a9655b3317c75fb497005a045254`. The standalone repository
starts with clean snapshots. Use this as a historical comparison point only.
There is no guarantee that a particular file still matches that tag. Never
merge unrelated histories or push predecessor history into this repository.

Keep two separate records. The **last reviewed commit** tells you where to
resume reading upstream changes. **Adopted fixes** identify what actually
shipped in Atlas. Reviewing a release never implies adopting it. Treat deferred
items and gaps in review coverage as still open. If no review record exists,
start at the historical reference and verify each relevant file independently.

## Read-only update check

1. Consult [official releases](https://github.com/toeverything/AFFiNE/releases)
   and [security advisories](https://github.com/toeverything/AFFiNE/security/advisories).
   Record the UTC date, latest published stable tag, release date, exact commit
   and source links. Include beta or canary only on request. Check intervening
   releases for fixes later reverted or superseded. Do not infer safety from
   the absence of a published advisory.
2. Resolve the tag against the official repository. With GitHub CLI available,
   these commands read remote metadata without changing local Git refs.

   ```sh
   repo=toeverything/AFFiNE
   gh api "repos/$repo/releases/latest" --jq '[.tag_name,.published_at,.html_url]'
   tag=$(gh api "repos/$repo/releases/latest" --jq .tag_name)
   target=$(gh api "repos/$repo/commits/$tag" --jq .sha)
   printf '%s %s\n' "$tag" "$target"
   ```

   For a named release substitute its tag before resolving the commit. Stop
   on failed lookups, unexpected tag changes or missing evidence. Report
   unavailable sources and the last verified point. Never guess a version.

3. Compare **upstream against upstream** first. Set `base` to the last fully
   reviewed upstream SHA or the starting reference above. Inspect ancestry,
   commits, linked PRs, tests and release notes.

   ```sh
   gh api "repos/$repo/compare/$base...$target" --jq '[.status,.total_commits]'
   gh api --paginate "repos/$repo/compare/$base...$target?per_page=100" \
     --jq '.commits[] | [.sha,.html_url,.commit.message] | @tsv'
   ```

   If histories diverge, find their common ancestor and inspect both sides.
   A compare page can omit files. For large ranges inspect individual commits
   and package histories. If needed, request a separate upstream checkout for
   exhaustive local comparison. Never configure Atlas to track AFFiNE.

4. Compare each candidate's **before, after and current Atlas** implementations.
   Follow renamed files, callers, tests and dependencies. Check whether Atlas
   already solves the bug differently. For example, inspect a tracked path
   at both upstream commits and the Atlas baseline without writing files.

   ```sh
   path=blocksuite/framework/store/src/index.ts
   for rev in "$base" "$target"; do
     gh api -H 'Accept: application/vnd.github.raw+json' \
       "repos/$repo/contents/$path?ref=$rev"
   done
   git show "HEAD:$path"
   git log --oneline -- "$path"
   ```

5. Classify each finding as **already covered**, **recommend port**, **defer**,
   **irrelevant** or **unverified**. Prioritize data loss, security exposure,
   sync corruption and crashes. Include UI and CSS regressions. For each
   recommendation give the user-visible effect, upstream evidence, Atlas paths,
   dependencies, risk, smallest change and acceptance test. State exactly which
   release range and components were checked. A partial review stays partial.

## Ownership and regression checklist

Use this map to find affected code. Both Atlas-specific and inherited files
can contain local fixes. A conflict-free patch can still remove behavior.

| Area                        | Inspect first                                                                                                                                | Preserve and verify                                                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Docs, canvas and databases  | `blocksuite/affine/`, `blocksuite/framework/`, `packages/frontend/core/`                                                                     | Existing blocks, links, images, tables, selection, undo, clipboard, canvas geometry, import and export       |
| Todos, habits and calendar  | `packages/frontend/tessera-core/`, `tessera-module/` and `atlas-shared/` under the same parent, `packages/frontend/core/src/modules/habits/` | Recurrence, reminders, timers, calendar dates, streaks, year view, timezone boundaries and persisted history |
| Offline storage and Drive   | `packages/common/nbstore/`, especially `src/impls/gdrive/`, native storage and Yjs patches                                                   | Existing workspaces, concurrent edits, attachments, deletions, reconnect, offline queue, backup and restore  |
| Desktop and Android         | `packages/frontend/apps/`, `packages/frontend/native/`, `packages/frontend/mobile-native/`                                                   | Package identity, existing profiles, sign-in, alarms, permissions, startup and resume                        |
| Navigation and presentation | `packages/frontend/core/`, `packages/frontend/atlas-theme/`, shared components                                                               | Atlas branding, tabs, keyboard and touch, small screens, dark mode, contrast and layout                      |

Read [removed features](REMOVED.md) before accepting dependencies. Keep offline
operation and optional Google Drive sync. Reject changes that restore unwanted
cloud services, account requirements, billing, AI, telemetry or update prompts.
Check new network requests, transitive dependencies and install scripts.
Review [NOTICE](../../NOTICE), [LICENSE](../../LICENSE), [LICENSE-MIT](../../LICENSE-MIT)
and affected file notices. Flag unclear redistribution rights before importing code.

## After the user approves a specific port

1. Record the clean Atlas base SHA and last known working package. Isolate the
   change on a topic branch. Use a separate worktree if there are local edits.
   Never reset a user's checkout. Keep secrets, profiles and backups outside Git.
2. Reproduce the problem with synthetic data. Add a focused failing regression
   test or document a reproducible visual check. Include a case that protects
   the existing Atlas behavior most likely to break.
3. Bring over only the needed logic, tests and prerequisites. Keep local
   adapters and unrelated fixes. Avoid wholesale folder replacement, blanket
   conflict choices and broad lockfile refreshes. If upstream changed several
   coupled APIs, list the dependency chain and split the work into testable
   changes. Pause for approval if the scope grows.
4. Review every changed path against the original Atlas SHA. Explain changes to
   schemas, wire formats, patches, permissions, native dependencies and licenses.
   Record the upstream PR and immutable SHA in the change description. Use
   `AFFiNE port` in the commit subject for future discovery.
5. Verify the candidate below. Report pending checks explicitly. A successful
   build alone cannot establish that existing data and behavior survived.

## Verification and recovery

Use [Atlas CI](../../.github/workflows/atlas-test.yml) for code tests. Check
the workflow at the candidate SHA. With permission, push a topic branch and open
a pull request targeting `main`. All 18 checks run on the PR, including for
documentation changes. Verify the exact SHA, job results and skipped jobs.
Without authorization to open a PR, leave CI pending.

- Require release fixtures, types, lint, unit shards, desktop, native, editor,
  Todos, browser previews, mobile Rust and Android alarms. Check all ten
  browser sweeps.
  [all-tests.sh](../../tools/atlas/all-tests.sh) excludes its separate browser
  mode from the default run.
- Follow [known checks](KNOWN-BUGS.md) and [Android sync checks](ANDROID-SYNC.md).
  Exercise Linux and Android with isolated test profiles. Compare before and
  after on the same fixtures. Use hidden displays and a headless emulator.
  Never wipe, uninstall over or experiment on a signed-in personal profile.
- For data changes, test a copy from the previous Atlas version, a fresh
  workspace and mixed old/new clients using isolated sync storage. Edit offline
  on both, reconnect in both orders, restart and confirm convergence, attachment
  integrity and no duplicate or resurrected items. Interrupt migration and
  verify recovery. Test restoring a backup before considering a rollout.
- If a check fails, hold the candidate. Identify the failing change and repeat
  the baseline case. Before release, revert only the port on the integration
  branch with approval. After distribution, prefer a corrected Atlas build with
  a higher version. Never assume an older binary can read newer data. Prevent
  incompatible writes from syncing and preserve both pre-change and current
  data before recovery. Rehearse recovery on copies first.
- For an explicitly approved release, follow [RELEASING.md](RELEASING.md)
  and [INSTALLING.md](INSTALLING.md). Verify package identity, signatures,
  checksums and the packaged upgrade using existing test data. Keep Atlas
  versioning independent. Report any real-device checks still pending.

## Review record template

Return this in chat for a read-only check. When asked to save the review,
append a dated entry to a review log beside this guide. Use `AFFiNE review`
in its commit subject. Link earlier deferred items. Keep private logs and
account details out of the record.

```text
UTC date / Atlas branch and SHA / working tree state
Upstream start and target tags and SHAs / release and advisory links
Coverage and gaps / last fully reviewed upstream SHA
Finding / PR or commit / relevant Atlas files / existing local fixes
Decision and reason / risks / prerequisites / acceptance test
Adopted Atlas commit and shipped version, if any
CI run and exact SHA / device evidence / skipped or failed checks
Data compatibility and recovery plan / outstanding items / next action
```
