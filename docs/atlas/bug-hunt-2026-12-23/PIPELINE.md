# AFFiNE branding and the update pipeline · 23 December 2026

Checked on branch `atlas` at `5ca3998270`. All tests ran in copies. Nothing in the project was changed, merged, built or published.

Test files, logs and the rename patch are not in Git. They are in `.atlas-sync/resume/bug-hunt-2026-12-23/` on the development machine.

## Answer

| What you change                             | Does the update pipeline still work?                                                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Only the names people see**               | **Yes.** Tested end to end with the real pending AFFiNE update, v0.27.5-beta.8.                                                             |
| Names people see, package names and folders | **No, not with today's pipeline.** It stops on conflicts in every larger update. Nothing breaks: it refuses to merge and publishes nothing. |
| Blind find and replace over everything      | **No.** It breaks the pipeline's own scripts and would break existing documents.                                                            |

The app updater, which moves installed apps to a new version, does not use the AFFiNE name at all. It relies on the product ID `com.tessera.atlas.app`, the package name `tessera-atlas` and the signing key.

## There are two update paths

1. **App updater.** Installed apps read a signed `latest.json` from the GitHub repository `sairamg8/tessera-atlas-releases`. AFFiNE names do not matter here. The data folder of the installed app is `~/.config/TesseraAtlas`, so renaming AFFiNE does not move user data. Only development runs use `~/.config/@affine/electron`.
2. **AFFiNE sync.** `tools/atlas/upstream-sync.sh` merges a new AFFiNE release into the fork. Git matches files by path and lines by content, so every renamed line and folder can turn into a conflict here.

## What was measured

"Conflicts" means files that still need a person after the pipeline has removed the areas this fork deleted on purpose.

| Test                                                          | Today      | Visible names, by hand rules | Every visible word | Plus `@affine/` packages | Plus folders and code |
| ------------------------------------------------------------- | ---------- | ---------------------------- | ------------------ | ------------------------ | --------------------- |
| Real pending update, v0.27.5-beta.8                           | 0          | 0                            | 0                  | 0                        | 1                     |
| A 4-month AFFiNE change, simulated                            | 61         | **65**                       | 82                 | 191                      | 360                   |
| Same 4 months, AFFiNE's side renamed first by the same script | not needed | not run                      | 46                 | 46                       | 46                    |

- The simulation uses the fork's last common commit `c1e42b63ff` as the base and `v0.27.4` as the other side. It is a stand-in for a large future update, not a forecast.
- Before removing the deleted areas, the real update shows 93 conflicts today. All 93 are in deleted areas.
- After a complete rename, old names also come back without any conflict: 121 files import `@affine/` again and would fail the type check.
- After the visible-only rename, 7 lines came back in the 4-month simulation. Two are seen by users, both in the tray menu: "Open AFFiNE" and "Quit AFFiNE Completely...".

### End-to-end test of the visible-only rename

121 lines in 80 files were changed, then v0.27.5-beta.8 was merged on top with the pipeline's own steps.

- Merge: 93 conflicts before cleanup, 0 after. Product identity files unchanged, version raised to 1.0.3, 0 forbidden terms, guards passed.
- Checks: install, project setup, templates, format, type check and lint pass.
- Tests: 301 pass (Drive sync 117, Todos 104, Todos core 48, shared code 25, reminders, updater and tray 7).
- One check failed at first. `stickers-templates.gen.ts` is generated from four picture file names that contain "AFFiNE". Renaming the four files fixed it, and format, type check and lint passed again.
- The only visible name left is "Built on AFFiNE (MIT license, by toeverything)" in About.

## Never rename these

They are stored in user data or required by the license. Changing them makes existing documents unreadable or breaks the license terms.

- Block names in every document: `affine:page`, `affine:note`, `affine:surface` and the rest.
- The stored map `affine:workspace-properties`, the key `affine-local-workspace` (`packages/frontend/core/src/modules/workspace-engine/impls/local.ts:86`), the browser database `affine-local` and the `.affine` file type.
- `LICENSE-MIT` and the credit in About.
- Everything in `tools/atlas`. `brand.json` lists `AFFiNE` as the previous name on purpose, and `upstream-sync.sh:119` checks the exact AFFiNE address. A blind replace makes `normalize-locale.mjs` stop with "Invalid brand configuration" and makes the address check fail.

## Where people still see AFFiNE today

- Window title: `packages/frontend/core/src/desktop/components/document-title/index.tsx:15,18`
- Tray tooltip: `packages/frontend/apps/electron/src/main/tray/index.ts:94`
- File dialog "Load Workspace from a AFFiNE file": `packages/frontend/apps/electron/src/helper/dialog/dialog.ts:220`
- HTML preview text, workspace card, error page and sticker names.
- Android still registers `affine://authentication` links (`AndroidManifest.xml:43-45`). If the real AFFiNE app is installed too, Android can offer Atlas for AFFiNE's sign-in.

## How to remove the name safely

`rebrand/out/visible-names.patch` is the version that passed the checks. It applies to `5ca3998270`. Use it as the list of places, not as the final change:

1. Leave out the 53 code comments. Nobody sees them, and each one can conflict later.
2. Keep "AFFiNE" in the 8 texts about the upstream project: `electron/src/main/atlas-upstream.ts:165,175`, `about/upstream.tsx` and `affine-update-prompt.tsx`. Otherwise the app offers "Tessera Atlas v0.27.5" while its own version is 1.0.2.
3. Leave out three lines that are not texts:
   - `native/media_capture/src/recording.rs`: it would need a new native build.
   - `electron/dev-app-update.yml`: it is a repository name.
   - `appName` in `electron/src/main/index.ts:65`: it is the data folder of builds with `BUILD_TYPE=internal`. Atlas releases use `stable`, so their data folder does not depend on it.
4. Read the remaining sentences. "exported from Tessera Atlas or Tessera Atlas" in `backup/import-workspace.tsx:31` needs new wording.
5. Rename the four sticker pictures and run the templates build, because `stickers-templates.gen.ts` is made from the file names.
6. Leave package names, folders, `affine:` names and `tools/atlas` as they are.
7. Let the daily check list visible names that came back with an AFFiNE update, as a notice only. Do not add the word to `tools/atlas/forbidden.txt`: a hit there stops the whole update, and 7 lines came back in the 4-month simulation.

### If a complete rename is wanted anyway

The pipeline has to rename AFFiNE's side with the same script before each merge. That brought the simulated 4-month update down to 46 conflicts, fewer than the 61 of today. Two parts of the pipeline need new paths at the same time:

- `removed-dirs.txt`, which lists the deleted areas, has to match the new folder names. If AFFiNE's side is not renamed first, it needs both spellings: with the new spelling alone, 378 files stay in conflict instead of 360.
- The identity check at `upstream-sync.sh:199-205`. Two Android updater files are listed under `app/affine/pro/plugin/`. After a folder rename the check finds nothing there and passes. Proven with a simulated hostile change to `AtlasUpdatePlugin.kt`: the old path passes, the new path stops the update.

This costs a permanent extra step in every update and changes nothing the user sees. The recommendation is to rename the visible names only.

## State of the pipeline today

- Its self-test passes. The daily check is active: last run 23 December 14:49, "Already up to date with AFFiNE v0.27.4", next run 24 December 09:00.
- The live update address answers 404, because no release has been published yet (open task #494). Until then no installed app can update itself.

## Findings in the update pipeline

### U1 · High · Fixed in `42c7a68529` · Update builds with old packages and an old native module

`scripts/atlas-release.mjs` now runs `yarn install --immutable`, `yarn affine init` and the templates build before every build, and the native build before the desktop apps. It stops if one of them fails. `tools/atlas/verify-release.sh` tests this. The text below describes the state before the fix.

- **Where:** `tools/atlas/update-and-publish.sh:51-65`. The merge is tested in a temporary copy with its own fresh install. The script then merges into the real checkout and starts `npm run release` at once. `scripts/atlas-release.mjs` does not install either.
- **Trigger:** the first AFFiNE release that changes a dependency or the Rust code. It has not happened yet: the only merge made by the pipeline so far changed no dependency.
- **Effect:** the published app is built from new source, old packages and an old native module. It can crash or behave differently from what was tested, and it goes to every device by itself.
- **Evidence, reproduced in two parts:**
  - `rebrand/stale-build.sh` runs the real scripts in a throwaway repository: "yarn calls in the real checkout before the build: 0", "installed=old lockfile=new | native binary=old native source=new", then "promoted".
  - The real Yarn 4.18 does not stop this. With a lockfile asking for `nanoid` 5.9.9 and 5.1.16 installed, `yarn affine init` ended with exit 0 and the app package still got 5.1.16.
- **How likely:** `yarn.lock` changed in each of the last three AFFiNE release windows. The native code changed in 0, 8 and 50 files. The native module on this machine is from 17 December.
- **Not affected:** 1.0.2 itself. Every installed package matches `yarn.lock`. The Rust source last changed on 30 November, and the later change to `Cargo.lock` only removed the server's crates.
- **Fix:** between merge and release run `yarn install --immutable`, `yarn affine init`, the templates build and the `@affine/native` build in the real checkout, and stop if one fails.

### U2 · Low · No retry in the app after a failed build

- **Where:** `upstream-sync.sh:247` clears the offer when the merge succeeds. If the build fails afterwards, the panel says "merged but not published" and offers no button to build again.
- **Evidence:** read in the code. The documentation describes it, so it may be intended.
- **Fix:** offer "Build and publish again" while the last run ended as merged but unpublished.

### U3 · Low · The script can stop without a message

- **Where:** `update-and-publish.sh:58-59`. If the daily check holds `sync.lock` just after the merge, the script exits. The error handler that notifies the user is set later, at line 63.
- **Evidence:** read in the code.
- **Fix:** wait for the lock for a few minutes, and set the handler before taking it.

## Repeat the tests

`rebrand/repo` holds the renamed copies as branches: `exp/atlas-S` (visible names by hand rules), `V` (every visible word), `P` (plus packages) and `F` (everything).

```bash
<repo>/.atlas-sync/resume/bug-hunt-2026-12-23/rebrand/simulate.sh <repo>
```

`rebrand/merge-steps.sh` and `rebrand/gates.sh` repeat the merge and the checks inside a checkout of `exp/atlas-S`. The test checkout itself was deleted to free 2 GB. Its results are in `rebrand/gates/`.
