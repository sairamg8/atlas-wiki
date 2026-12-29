# Upgrade and downgrade pipelines · December 29, 2026 · branch `sweep/updates`

859/1,811 checks complete. 19 bugs fixed, all in [KNOWN-BUGS](../KNOWN-BUGS.md) under "Fixed in the sweep of the upgrade and downgrade pipelines".

What ran, in a throwaway copy with the real AFFiNE history (nothing was published):

| Real AFFiNE version            | Result of the dry run from v0.27.5                                                                                                                                                                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| v0.27.5-beta.6                 | passes everything: packages, types, linter, all tests (5 minutes)                                                                                                                                                                                                                       |
| v0.27.5-beta.7 to beta.10      | merge without a conflict; beta.8 and beta.10 also there and back: only the version number differs                                                                                                                                                                                       |
| v0.27.5-beta.5, beta.4, beta.3 | 3, 10 and 37 files need a person                                                                                                                                                                                                                                                        |
| v0.27.6-beta.0                 | 2 files need a person: `nbstore/src/sync/blob/peer.ts` and `sync/doc/peer.ts`. `Cargo.lock` is listed too and needs no thought. Solved by hand in the copy, it passes everything. From there back to v0.27.5 and beta.8 and forward again: no conflict, only the version number differs |

- The copy has the public snapshot, so it does not know how the last switch was solved. On the real `atlas` more is solved by itself (`reuse-merges.mjs`).
- DE3 ran in a real Electron against a server that breaks in twelve ways, with stand-ins for `pkexec` and `apt-get`.
- DE5 stays ◐: an installed app was not taken back. DE1 and DE2 need the real package.

**The two files of v0.27.6**, both sides kept:

- `blob/peer.ts`, upload loop: Atlas's side (it waits longer while Drive is full).
- `blob/peer.ts`, `fullUpload`: Atlas's `marked` part, and AFFiNE's `uploadFailures` test around `needUpload.push` with `this.remote.hasIndexedBlob ||` in front. Without that a file reaches Drive up to five minutes after the network is back; `added-again.spec.ts` finds it.
- `doc/peer.ts`, `eligible`: both conditions, joined with `||`.

The steps are in [UPSTREAM-SYNC](../UPSTREAM-SYNC.md) under "When a version stops on conflicts".

Next: the desktop rows of part 7.

---

# Sweep checkpoint · December 29, 2026 · branch `main`

858/1,811 checks complete. The work goes on in `sairamg8/atlas-wiki`. `main` holds everything, the work of `sweep/dec29` included. Start a new sweep branch from `main`. [Atlas tests 52457460761](https://github.com/sairamg8/atlas-wiki/actions/runs/52457460761) passed at `7813938`.

- **Todos (part 5)** is complete except TO29 Keys: the Constellation is a canvas that Tab does not reach. That needs a decision, see [KNOWN-BUGS](../KNOWN-BUGS.md).
- **Habits (part 6)** is complete except HA21, which needs a real account.
- **Sync (part 7)**: all web rows are complete. SY4 to SY6, SY20, SY25 and SY34 to SY38 need the desktop app, SY33 a real account.
- The window of TO35 never opens, because the app always merges by itself. Its Dark box is "–".
- "Many" ran with 500 todos, 500 focus sessions, 30 groups and 25 boards. Nothing blocks longer than 240 ms.

The fixes are in KNOWN-BUGS under "Fixed in the sweep of 29 December". Each has a line there.

**Before the next export:** the local `atlas` branch does not have the commits after `47d05e92f2`. Take them over first (`git log --oneline 47d05e92f2..origin/main`), else `tools/atlas/export-public.sh` overwrites them.

Next: the desktop rows of part 7, then `cat docs/atlas/sweep/01-shell.md`.

---

# Native dependency removal · December 27, 2026 · 45cd2f5ef3

Pushed to private `sweep/atlas-dec26`. The default `atlas` branch is unchanged.
Removed `packages/common/native`, its Hashcash bindings and Cargo dependencies.
N-API now converts storage errors directly. The AFFiNE update script prunes
removed paths and rejects new consumers. The guard applies to the sweep branch.
The deployment checkout still needs the reviewed changes before using them.

[Run 52089924491](https://github.com/sairamg8/atlas-affine/actions/runs/52089924491)
started zero steps across all 13 jobs. GitHub reported failed payments or a
spending limit. After billing is restored, run
`gh run rerun 52089924491 -R sairamg8/atlas-affine` and check all 13 jobs.
The earlier green run predates this change. No local test runs. Cargo metadata
resolved offline with the updated lockfile. The mobile Rust check targets the
Linux host. Android instrumentation and a signed device build remain unverified.

Leave the repo private. Separate AGPL dependencies include affine_doc_loader,
affine_importer, affine_merge, affine_preview and memory-indexer. Review license
obligations and historical content before distribution. Prior setup drafts
remain uncommitted. The stable AFFiNE conflicts below are still unresolved.

---

# Sweep checkpoint · December 27, 2026 · 792819f5f4

The user switched to failure-driven checks. [Atlas tests 52082966821](https://github.com/sairamg8/atlas-affine/actions/runs/52082966821) passed all 12 jobs on `sweep/atlas-dec26`. The checklist baseline stays at 635/1,812. The new checks are separate.

- 4c3accde64 protects existing backups on replacement failure, refreshes Drive files on retry, detects missing export paths and reports import/export errors.
- c291d848da queues Drive deletion after native success, surfaces Android deletion failures and expires stale deletion prompts.
- 792819f5f4 waits for reconnect and clears simulated failures in SY2. The previous run passed 23 tests across the four changed suites but failed SY2.

Publication and renaming await review. The real AFFiNE v0.27.5 dry run against local atlas 3a2da502a4 stopped on Cargo.lock, blocksuite/framework/std/src/inline/range/range-binding.ts and packages/frontend/i18n/src/i18n-completenesses.json. CI fixtures and current branch checks passed separately. No merge, release or visibility change.

Next inspect `cat .atlas-sync/conflicts.txt` and the setup draft in docs/atlas/CONFIGURATION.md. Await the user's decision on conflicts, native licensing, OAuth and migration before changing those areas.

---

# Sweep checkpoint · December 27, 2026 · 07:48 UTC

635/1,812 checks complete. 59 fixes verified. Branch `sweep/atlas-dec26`. [Atlas tests 52075824725](https://github.com/sairamg8/atlas-affine/actions/runs/52075824725) passed all 12 jobs at `ba37f50db4`. No merge or release.

The new shell job covers SH1–6. [Browser logs](https://github.com/sairamg8/atlas-affine/actions/runs/52075824725/job/161020872120) confirm both storage limits, retry, offline first start, recovery on a second simulated device, workspace switching, Home and missing links. Two storage failure modes shared one workspace creation fix. The worker now returns pending deletes without a Drive refresh. Unknown documents have an offline exit. SH4 covers browser Home. Closing the last native tab still needs desktop testing.

Next run `cat docs/atlas/sweep/01-shell.md`. Continue SH3 Two and SH7–8 data checks. Import moved to Settings > Backup. Use disposable fixtures in GitHub CI and push only the sweep branch. Check HA2 with active reminders separately. CA4 and CA8 remain unconfirmed. Real devices and Google account still outstanding.

---

# Sweep checkpoint · December 27, 2026

619/1,812 checks complete. 56 fixes verified. Branch `sweep/atlas-dec26`. [Atlas tests 52067321871](https://github.com/sairamg8/atlas-affine/actions/runs/52067321871) passed all 11 jobs at `2f711a6ba1`. Checklist through `21f4a636e8`. No merge or release.

DO18 Two passed eight concurrent trials. TO40 passed all six alarm-tab tests and type checking. CA23 passed at six sizes using toolbar paging. SH1 start screens, HA1/4 keyboard actions and HA5 year map passed the recorded checks. [Browser results](https://github.com/sairamg8/atlas-affine/actions/runs/52067321871/job/160993853583) confirmed the journal and first note survived reload after cancelling a pending-write warning, waiting for save and retrying. Choosing to leave immediately can still discard unsaved edits. Web onboarding now returns to the workspace. HA2 passed with layout reminders off and HA8 alarms exercised separately.

Next run `cat docs/atlas/sweep/01-shell.md` and continue SH1/SH2 Offline and Full, SH1 Two, and remaining data checks per README. Check HA2 again with an active reminder at 390 × 400. CA4 and CA8 still need scope decisions. Real devices and Google account remain outstanding. Use GitHub CI on the sweep branch.

---

# Paused at user request · December 26, 2026

606/1,812 checks complete. 52 fixes verified in the sweep. Branch sweep/atlas-dec26. Last pushed b5ef21f0a7. Local code through 20034fd22f. No merge or release.
[CI 51957465449](https://github.com/sairamg8/atlas-affine/actions/runs/51957465449) passed 8 of 11 jobs including Todos, habits, desktop/editor, unit tests, Android and updater fixtures. SY3, SY10, SH36, DO8 and CA26 passed individually.
When resumed, rerun local DO18 selector and TO40 type guard in CI. DO18 read an empty trailing paragraph in all eight trials. Both link unit tests passed but browser verification remains open. CA23 timed out locating the panel during resize. Check its lifecycle at each width. Then continue the full sweep. CA4 and CA8 are missing menu actions pending scope decisions. Real devices and Google account still outstanding.

---

# Paused 26 December 2026 at user request

582/1,812 checked. Local sweep/atlas-dec26 at f8c212d6a0, pushed through a9a58410ef. Checklist edits remain local. No merge or release.
[Run 51921106962](https://github.com/sairamg8/atlas-affine/actions/runs/51921106962) passed units, desktop/editor, lint/types, Android alarms and updater fixtures. HA4 and HA6 passed. HA2 Two and TO33 Two timed out. HA9 Keys/Width and TO3/4 Width failed. Local commits add fixes and more checks including real upstream candidate validation and DE4 panel tests. They await CI.
When resumed, inspect sync job 160528288589 including DO18 and SY10 first. Reconcile KNOWN-BUGS with results, investigate HA2 and rerun via sweep branch. Real devices and account remain outstanding. Older notes below are historical.

---

# Sweep: where it stopped and how to go on

State: 25 December 2026. The sweep stopped because the time was used up, not because it is finished. Everything is on `atlas`.

## Do this first

1. Look at the workflow "Atlas tests" for the head of `atlas`. Its result was not known when this was written. If a job is red, fix that first.
2. Check **DO18 Two**: two devices type and add a link with "@" in the same line at the same time. In one of four runs the words of the second device were missing. The cause is not known. If it is real, text can be lost.
3. Read the [README](README.md) (marks, columns, order, rules) and [KNOWN-BUGS](../KNOWN-BUGS.md), with the section "Suspicions of the sweep, not checked yet".

## What is done

- 529 of 1,812 boxes are ticked. The marks in the files of this folder are the exact progress.
- 39 bugs were found and fixed: 8 high, 13 medium, 18 low. No confirmed bug is open.
- First stage, the columns Restart, Offline, Two and Full: done for sync in the web app, editor, canvas and Todos. Docs is done except DO8 Full, DO18 Two and DO24 Restart (over midnight).

## What is next, in this order

1. The three boxes of docs above.
2. First stage for habits (part 6): the rows are written in `harows.mjs`, but none has passed yet. Then the shell with sidebar, settings and search (part 1). Nothing is written for it.
3. The desktop rows of sync (SY4 to SY6, SY20, SY25, SY34 to SY38) with the packaged Linux app.
4. The other columns (Mouse, Keys, Width, Dark, Text, Many) for the parts 3, 5, 4, 2, 6, 1.
5. `08-desktop.md`, then the ◐ boxes, then `10-days.md`.
6. A second pass over the rows that had a high or medium bug: SY1, SY10, SY11, SY12, SY14, SY28, ED6, ED11, ED13, TO10, TO12, TO21, TO28, TO33, CA19, CA31, DO6, DO7, DO8, DO16.

Rows marked `phone`, `account` and `installed` stay open for a person with the real devices.

## Rules

- Tick a box only after a real run in the app or in a test. Finish a row before the next one, never take samples.
- For each bug: a line in KNOWN-BUGS, a test that fails on the old code, the smallest fix, the whole row again, then ☑.
- Work on an own branch, commit after each fix, push often. `atlas` only when the owner asks for it.
- Once per batch: `yarn tsc -b tsconfig.json`, `yarn lint:ox` and oxfmt (never on `packages/frontend/atlas-shared`).
- English only, no new features, no refactoring next to a fix, no real Google account, no secrets in Git.

## Test tools

`sweep-tools.tar.gz` holds the scripts of the sweep. They are quick tools without polish, and they are packed so that lint does not read them. Unpack them outside the repository.

- `app-patch/sim.patch` and `app-patch/sim/` (goes to `packages/frontend/apps/web/src/sim/`) make the web app talk to the simulated Google. **Never commit them.** Hide the four patched files with `git update-index --skip-worktree`.
- `scripts/google.mjs` is the simulated Google, `scripts/lib.mjs` opens two devices. The engines `eddata`, `cadata`, `todata` and `alldata` run rows from the files `*rows*.mjs` through Restart, Two, Offline and Full.
- The shell scripts hold fixed paths of the old container. Change them first. `lots.sh` runs rows, `vt.sh` runs unit tests, `mark.py` ticks boxes, `left.py` lists open ones, `bug.py` adds a fixed bug to KNOWN-BUGS.
- Start the web app with `yarn affine @affine/web dev` (port 8080).

## Learned on the way

- Full disk: after `Storage.overrideQuotaForOrigin` wait 34 seconds, Chromium keeps the old value for about 30.
- Type at human speed (about 15 ms for a letter), and bring a second tab to the front before typing in it.
- Do not change sources or commit in the folder of the dev server during a browser check, it builds again. A second worktree for commits solves that.
- With 16 GB of memory run at most two heavy scripts next to the dev server.
- Causes of most serious bugs: a Yjs list or object written again as a whole, two uploads to Drive in the same second (Drive has no If-Match), a page that read a value once and did not follow changes.
- Seeds that create a Yjs list for the first time must be the same on every device. Two seeds in one doc need different author numbers: tags use 1, collections use 2.
- `workbench.openDoc(…, { at: 'active' })` from an effect can replace the wrong half of a split view.
- Specs in `blocksuite/framework/std` are not run by the workflow. Put them into `blocksuite/affine/all/src/__tests__`.
