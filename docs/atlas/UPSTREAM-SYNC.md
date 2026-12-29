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

| Command                                 | Result                                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `tools/atlas/upstream-sync.sh dry-run`  | Validate a detached candidate from committed `atlas`. Leave the checkout and branch untouched. |
| `tools/atlas/upstream-sync.sh merge`    | Save a verified candidate to a local review branch.                                            |
| `tools/atlas/upstream-sync.sh auto`     | Fast-forward a clean, unchanged `atlas` to the verified result.                                |
| `tools/atlas/upstream-sync.sh check`    | Run the checks against the checkout without merging.                                           |
| `tools/atlas/upstream-sync.sh versions` | Fetch the version tags and list them in `.atlas-sync/versions.json`. Takes seconds.            |

Only one run at a time: a second run stops with `Another upstream check is active`.

There is no separate service. The desktop app looks for new versions 15 seconds
after its start and every six hours (`upstream-sync.sh versions`). It only
fetches tags. When the line chosen in Settings → About → AFFiNE updates (Stable
or Beta, saved in `.atlas-sync/channel`) has a newer version, the app says so.

**Upgrade** in that message, or **Upgrade** / **Downgrade** next to the version
list in Settings, first starts the dry run of that version. The list holds every
newer stable and beta version, never canary, and the older ones that use the same
database (`tools/atlas/database-paths.txt`). An older version with another
database could not open the notes, so the script refuses it.

When the dry run passes, it writes `.atlas-sync/offer.json` and the app asks one
last time. When it does not, the app shows the reason and nothing has changed.
A commit on `atlas` after the dry run ends the offer: choose the version again.

A switch merges against the AFFiNE version that is in `atlas` now, so it works in
both directions, and the result always gets a higher Atlas version. Conflicts that
were solved by hand at the last switch are solved the same way
(`tools/atlas/reuse-merges.mjs`). Other conflicts stop the dry run.

**Not now** hides the prompt for that version; it stays
available in Settings. **Update** is bound to the tag and commit shown when it
was pressed: if another release is on offer by then, or the upstream tag moved
to another commit, nothing is merged and the app says so. It runs `tools/atlas/update-and-publish.sh`:
`upstream-sync.sh auto` (merge with every check), `npm run release`,
`sha256sum -c`, then `npm run release:publish`. The release first installs the
packages and builds the native module of the merged commit. Installed apps then update
themselves. Each phase shows live in Settings → About; a failure sends a
notification and leaves `atlas` merged but unpublished (see
`.atlas-sync/release.log`). Then there are three ways on: **Build and publish
again**, the same after a commit on `atlas` that repairs the build, or another
version from the list. Update refuses to start while the checkout has
uncommitted edits.

The panel and the prompt exist only in the desktop app on the computer that
holds this repository (the path is the build's root, `__ATLAS_REPO_ROOT__`).
Logs: `app-dry-run.log`, `app-update.log`,
`release.log`, `conflicts.txt`, `forbidden.txt`, per-check logs, and
`status.json` / `history.jsonl` for the panel. An
earlier version used a systemd timer. Remove it with
`systemctl --user disable --now atlas-upstream.timer`.

## When a version stops on conflicts

**A newer version:** merge it by hand on a clean `atlas`. `git merge` alone reports about 40 files; the next two commands solve all but the ones that the panel listed.

```bash
git merge --no-commit --no-ff refs/upstream-tags/<tag>
```

```bash
git rm -q -rf --ignore-unmatch -- $(grep -v '^#' tools/atlas/removed-dirs.txt)
```

```bash
node tools/atlas/resolve-overlays.mjs
```

Solve the files that `git status` still lists. For `Cargo.lock`:

```bash
git checkout --theirs -- Cargo.lock && cargo fetch
```

Then the name, the version and the format:

```bash
node tools/atlas/brand.mjs && node tools/atlas/version.mjs patch && git add -u
```

```bash
yarn install && git diff --cached --name-only --diff-filter=ACMR -z | xargs -0 yarn oxfmt --no-error-on-unmatched-pattern && git add -u
```

The subject of the commit has to be exact. It tells the next switch which AFFiNE is in `atlas`, and going back and forward again then uses your solution.

```bash
git commit -m "chore(atlas): merge checked AFFiNE <tag>"
```

```bash
tools/atlas/upstream-sync.sh check
```

**An older version**, or one that was in `atlas` before: git calls it merged already, so this does not work. Move the lines of Atlas in the listed files away from the lines that AFFiNE changed, best into a file of their own, commit that on `atlas` and start again. Or choose a nearer version.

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

To take the AFFiNE version back out, choose an older one in Settings. After a
manual [git revert](RENAME-AND-DOWNGRADE.md#take-an-official-affine-version-back-out)
no update runs until it is put back: git counts its commits as merged and would
leave their changes out of every later update.

## What an upgrade or downgrade can change

It is a merge, not a replacement. AFFiNE's own files become the ones of the
chosen version, our lines in them stay, and a file that AFFiNE does not have
(Todos, Habits, Canvas, Drive, updates) has to come out as it was, or the run
stops. `modules/atlas-update/our-screens.spec.ts` lists the places where AFFiNE's
code shows our screens; it runs in each update.

Tried on 29 December 2026 with the real versions, from v0.27.5 up to
v0.27.6-beta.0, down to v0.27.5-beta.8 and back to v0.27.5:

- all 909 files that only Atlas has were identical after each step, and all of
  our lines in 521 files of AFFiNE were there;
- after the way back the only difference to the start was the version number;
- the built desktop apps opened one data folder after the other: docs, canvases,
  folders, tags, todos, habits and settings were all there, every screen of Atlas
  was visible, and a second device on the first version kept in sync.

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
- The lines of the removed native crates stay out of `Cargo.toml` in the same way.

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
