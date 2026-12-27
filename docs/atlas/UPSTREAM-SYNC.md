# Bringing AFFiNE changes into Atlas

Use Node 22. Atlas follows **AFFiNE stable releases** by default: the newest
`vX.Y.Z` tag of the official AFFiNE remote. `ATLAS_SYNC_CHANNEL` changes the line:

| Channel            | Target                                                                   |
| ------------------ | ------------------------------------------------------------------------ |
| `stable` (default) | newest `vX.Y.Z` tag                                                      |
| `beta`             | newest `vX.Y.Z` or `vX.Y.Z-beta.N` tag (a release sorts after its betas) |
| `canary`           | the `canary` branch (daily development code)                             |

Tags are fetched into `refs/upstream-tags/`, never into this fork's own tags. A
tag that is already part of `atlas` prints `Already up to date with AFFiNE <tag>`.
An explicit ref argument overrides the channel. Set `ATLAS_SYNC_NO_FETCH=1` to
use the refs already fetched, offline. The chosen tag is written to
`.atlas-sync/upstream-tag.txt` and into the merge commit subject
(`chore(atlas): merge checked AFFiNE v0.27.5`).

| Command                                | Result                                                                                         |
| -------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `tools/atlas/upstream-sync.sh dry-run` | Validate a detached candidate from committed `atlas`. Leave the checkout and branch untouched. |
| `tools/atlas/upstream-sync.sh merge`   | Save a verified candidate to a local review branch.                                            |
| `tools/atlas/upstream-sync.sh auto`    | Fast-forward a clean, unchanged `atlas` to the verified result.                                |
| `tools/atlas/upstream-sync.sh check`   | Run the checks against the checkout without merging.                                           |
| `tools/atlas/install-timer.sh`         | Enable the weekly user timer on this machine.                                                  |

Only one run at a time: a second run stops with `Another upstream check is active`.

The timer runs every day at 09:00 local time and catches up after login. It
runs `scheduled.sh`: a dry run only, on the line chosen in Settings → About →
AFFiNE updates → Follow AFFiNE releases (Stable or Beta, saved in
`.atlas-sync/channel`; switching drops an offer from the other line). Only the
followed line is ever offered: a check by hand of Canary, the other line or a
named ref reports its result and leaves the offer alone.
**Check now** in the same panel runs that check at once. Nothing is merged,
built or published by the timer. A release that is already part of `atlas`
ends the run at once; a release that already passed on the same `atlas` is not
checked again (`ATLAS_SYNC_SKIP_CHECKED=1`).

When a newer AFFiNE release passes, the dry run writes `.atlas-sync/offer.json`
and the user is asked once per release:

- a desktop notification ("AFFiNE vX.Y.Z is available"), and
- in the desktop app, a prompt with **Update** and **Not now**, plus the same
  choice in Settings → About → AFFiNE updates.

**Not now** hides the prompt until a newer release passes; Update stays
available in Settings. **Update** is bound to the tag and commit shown when it
was pressed: if another release is on offer by then, or the upstream tag moved
to another commit, nothing is merged and the app says so. It runs `tools/atlas/update-and-publish.sh`:
`upstream-sync.sh auto` (merge with every check), `npm run release`,
`sha256sum -c`, then `npm run release:publish`. The release first installs the
packages and builds the native module of the merged commit. Installed apps then update
themselves. Each phase shows live in Settings → About; a failure sends a
notification and leaves `atlas` merged but unpublished (see
`.atlas-sync/release.log`). Update refuses to start while the checkout has
uncommitted edits.

The panel and the prompt exist only in the desktop app on the computer that
holds this repository (the path is the build's root, `__ATLAS_REPO_ROOT__`).
Logs: `.atlas-sync/scheduled.log`, `app-dry-run.log`, `app-update.log`,
`release.log`, `conflicts.txt`, `forbidden.txt`, per-check logs, and
`status.json` / `history.jsonl` for the panel. Disable the timer with
`systemctl --user disable --now atlas-upstream.timer`.

## After an update: smoke test

The Android app mounts the desktop UI (`apps/android/src/app.tsx`), so every
AFFiNE change to the desktop UI also lands on the phone. Update publishes in
one go, so check both once the devices have installed it:

1. Desktop: install the new rpm, start it. The last workspace opens (no blank
   view). Open and edit a doc, an edgeless board and a journal.
2. Todos: create a todo with a reminder, start and stop a focus timer.
3. Sync: an edit on the desktop reaches the phone (and back) within seconds.
4. Settings → About shows the new version.
5. Android (emulator `Atlas_Fresh_Sync`, then the phone): status bar and gesture
   bar insets, back gesture, Settings pages, doc editor toolbar, Todos.

Devices install a published release within six hours or at the next start
(see [UPDATER-PLAN.md](UPDATER-PLAN.md)). If a check fails, fix it on `atlas`
and publish a patch release with `node tools/atlas/version.mjs patch`,
`npm run release` and `npm run release:publish`.

To take the AFFiNE version back out, follow
[these steps](RENAME-AND-DOWNGRADE.md#take-an-official-affine-version-back-out).
No update runs until it is put back: git counts its commits as merged and would
leave their changes out of every later update.

## Review gates

Each run locks its report directory and pins the upstream revision. A temporary
worktree keeps removed directories and files deleted, rejects unresolved
conflicts, checks protected files and forbidden patterns, normalizes locale
values and increments the fork patch version. An immutable install, workspace
generation, type check, lint, sync, Todos, updater and reminder tests must pass.
See [Android and Drive sync checks](ANDROID-SYNC.md) for the regression cases
and the remaining checks on a phone.
The final tree must match the checked tree. Neither a failed check nor an edit in
the main checkout can trigger promotion. Inspect conflicts using the reported
revision on a separate review branch. No credentials are copied to candidates.
Worktrees isolate files, but build code runs as your user. Keep the upstream
remote restricted to the trusted AFFiNE repository.

## Branding

The displayed product is Atlas Wiki. `tools/atlas/brand.json` holds the name and
the names it replaces (AFFiNE and Tessera Atlas). `node tools/atlas/brand.mjs`
puts the name into the translations and into every code file that shows text
(`brand-code.mjs` says which); `--check` only reports. The pipeline runs it after
each merge, so a text that AFFiNE adds or changes gets the Atlas name by itself:

- A conflict that is only about the name is solved by `resolve-overlays.mjs`: it
  renames AFFiNE's side and the common ancestor first and merges again.
- Files where the old name is meant (attribution, "newer AFFiNE version" notice,
  import of AFFiNE backups, the old Drive folder and data folder) are listed in
  `tools/atlas/brand-keep.txt`.
- Comments and code names (`@affine/*`, `affine:` blocks) are never renamed. A
  complete rename of the code gave 360 conflicts in a simulated four-month update,
  the rename of visible text none (`bug-hunt-2026-12-23/PIPELINE.md`).
- `README.md`, `SECURITY.md` and `CHANGELOG.md` always stay ours.

For another new name change `displayName`, add the old one to `previousNames` and
run `brand.mjs`. The package name, the data folder, the Drive folder, the URL scheme
and the pictures are not in `brand.json`: read
[RENAME-AND-DOWNGRADE.md](RENAME-AND-DOWNGRADE.md) first. The Android application
ID, storage keys, signing keys and update product ID must never change.

## Testing the pipeline

Run `tools/atlas/verify-pipeline.sh` for offline Git fixtures. These use a
temporary repository and a stand-in for Yarn to test conflict handling, dirty
worktrees, product names, version changes, pruning, rejected checks and successful
promotion. The actual candidate runs Yarn with immutable dependencies, explicitly
rebuilds the ignored template files from the tracked archives and checks formatting.

Run `tools/atlas/verify-release.sh` after a change to `scripts/atlas-release.mjs`. It
runs the real release script with stand-in tools and checks that packages, templates
and the native module are refreshed first, and that a failure stops the release.
`dry-run` and `auto` use the same checks. Never copy generated assets from the
main checkout into a candidate.
