# Name change, update and downgrade

State: 25 December 2026. Version 1.1.0 is the first one called Atlas Wiki. It is not released yet. Up to 1.0.2 the app was called Tessera Atlas.

| Question                                                   | Answer                                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Does the update from Tessera Atlas keep my data?           | Yes: workspaces, todos, settings, Google sign-in and the Drive folder.                                        |
| Can I go back to Tessera Atlas 1.0.2?                      | Yes, with one special command on Linux. On Android only by uninstalling, which deletes the data of the phone. |
| Can I go back from one Atlas Wiki version to an older one? | Yes on Linux, as long as the newer one did not change the database.                                           |
| What if the newer one did change the database?             | The older one does not open it, changes nothing and says why.                                                 |
| Does the new name make official AFFiNE updates harder?     | No. The newest AFFiNE merged with the same single conflict with and without the new name.                     |
| Can an official AFFiNE version be taken back out?          | Yes. [Three steps](#take-an-official-affine-version-back-out), and one before the next update.                |

## What changes

| Thing                         | Up to 1.0.2              | From 1.1.0            |
| ----------------------------- | ------------------------ | --------------------- |
| Name on every screen          | Tessera Atlas, AFFiNE    | Atlas Wiki            |
| Linux package and command     | `tessera-atlas`          | `atlas-wiki`          |
| Program folder                | `/usr/lib/tessera-atlas` | `/usr/lib/atlas-wiki` |
| Menu entry                    | `tessera-atlas.desktop`  | `atlas-wiki.desktop`  |
| Data folder on a new computer | `~/.config/TesseraAtlas` | `~/.config/AtlasWiki` |
| Folder in Google Drive        | Tessera Atlas Sync       | Atlas Wiki Sync       |
| App links                     | `tessera-atlas://`       | `atlas-wiki://`       |
| Package files                 | `Tessera-Atlas-…`        | `Atlas-Wiki-…`        |

A computer that already has `~/.config/TesseraAtlas` keeps using that folder and its keyring entry. That is why the update finds everything and an older version still works afterwards. The same goes for a Drive that already has "Tessera Atlas Sync": no second folder is made, so devices with 1.0.2 and with 1.1.0 share one. You may rename it in Drive once every device has 1.1.0.

## What stays, and must stay

Changing one of these loses data or ends the updates of installed apps:

- the Android application ID `com.tessera.atlas.app` and the signing key
- the update product ID `com.tessera.atlas.app`, the update key and the feed address with the repository name `tessera-atlas-releases`
- names of storage keys, databases, events and Android notification channels
- block names such as `affine:page` and the `.affine` file format
- the keys of todos such as `TES-12`, because people know and use them

These stay for other reasons:

- Code names such as `@affine/*`. Renaming them gave 360 conflicts in a simulated update of four months, the visible texts gave none.
- The words "Built on AFFiNE" in About, the license files and the credits in the README. The MIT license asks for them.
- Links to AFFiNE in screens that Atlas Wiki never opens, such as sign-in, shared pages and meetings (macOS and Windows).

### AFFiNE servers that are still used

Nobody sees these addresses, but AFFiNE can change or close them at any time, also without an update of Atlas Wiki. The first two get the address of every link and picture that is pasted.

| Used for                                                            | Address                                  | Without it                                                                          |
| ------------------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------- |
| Title, text and picture on the card of a pasted link                | `app.affine.pro/api/worker/link-preview` | The card shows only the address                                                     |
| Pictures of these cards, and pictures in text pasted from a website | `app.affine.pro/api/worker/image-proxy`  | Atlas Wiki asks the website itself; many refuse, and then the picture is missing    |
| Preview of an HTML code block                                       | `affine.run/static/container.html`       | The preview stays empty                                                             |
| Fonts for the export as PDF                                         | `cdn.affine.pro/fonts`                   | The fonts of the app are used; Chinese, Japanese and Korean text cannot be exported |

## Update from Tessera Atlas 1.0.2

Fedora:

```bash
sudo dnf install ./Atlas-Wiki-1.1.0-1.x86_64.rpm
```

Debian and Ubuntu:

```bash
sudo apt install ./Atlas-Wiki_1.1.0_amd64.deb
```

Android: open the APK, or accept the update in the app. Android sees the same app with a higher number.

What to expect on Linux:

1. The new package removes the old one by itself.
2. After an update from inside the app, the app does not start again by itself this one time: its old program folder is gone. Start "Atlas Wiki" from the menu.
3. A pinned icon of Tessera Atlas in the dock no longer works. Pin the new one.

**Only if the 1.0.2 deb is installed:** its own removal script fails with `old tessera-atlas package prerm maintainer script subprocess failed` and stops the update. This gets it out of the way:

```bash
sudo touch /usr/share/metainfo/affine.metainfo.xml
```

Then install the new deb again. The scripts of the new package do not have this fault.

## Go back to an older version

| From → to                        | Fedora                                                        | Debian, Ubuntu                                                     | Android                 |
| -------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------- |
| Atlas Wiki → an older Atlas Wiki | `sudo dnf downgrade ./Atlas-Wiki-<old>-1.x86_64.rpm`          | `sudo apt install --allow-downgrades ./Atlas-Wiki_<old>_amd64.deb` | not possible, see below |
| Atlas Wiki → Tessera Atlas 1.0.2 | `sudo dnf swap atlas-wiki ./Tessera-Atlas-1.0.2-1.x86_64.rpm` | `sudo apt install ./Tessera-Atlas_1.0.2_amd64.deb`                 | not possible, see below |

- A plain `rpm -U` or `dnf install` of an older package is refused, with "which is newer than" or "conflicts with (installed) atlas-wiki". Nothing is changed by the attempt.
- The 1.0.2 deb ends every installation with an error, because its `postinst` script is wrong. That is not caused by going back.
- Android refuses every lower number: 1.0.2 is 1000002 and 1.1.0 is 1001000. The only way is to uninstall, and that deletes the notes on the phone. Sync first. The better way is a new version with the old code and a higher number.
- The app offers an update again after you went back, because the feed still names the newer version. Do not confirm it.

## When a newer version changed the data

| Kind of change                                 | What an older version does                                                                       | Data                                              |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| New step in the database (desktop, Android)    | Does not open it: `migration 6 was previously applied but is missing in the resolved migrations` | unchanged                                         |
| New step in the database (browser)             | Does not open it: `The requested version (3) is less than the existing version (4).`             | unchanged                                         |
| A block type or block version it does not know | Opens the doc and hides that block                                                               | the block stays, also after an edit and a restart |
| A tab with a kind of page it does not know     | Starts, the tab has no icon. 1.0.2 and older did not start at all                                | unchanged                                         |
| Files in Drive written by the newer version    | Reads what it knows. Todos: refuses a file of an unknown format and does not overwrite it        | unchanged                                         |

Up to 1.0.2 the first two showed grey bars forever. Since 1.1.0 a message says "This workspace cannot be opened", why, and what to do. The version you go back to has to have this message, so 1.0.2 still shows the bars.

Atlas 1.0.2, 1.1.0 and AFFiNE v0.27.5-beta.10 use the same five database steps. Going back between them is safe.

**Before you take in a new AFFiNE version**, see whether it changes the database. Lines here mean that a device cannot go back once it has opened its data with it:

```bash
git diff --stat atlas...refs/upstream-tags/<tag> -- packages/frontend/native/schema packages/common/nbstore/src/impls/idb/schema.ts
```

## Official AFFiNE versions

How they get in is in [UPSTREAM-SYNC.md](UPSTREAM-SYNC.md). For the new name this matters:

- Every text that AFFiNE adds or changes gets the Atlas name during the merge.
- A conflict that is only about the name is solved by itself.
- If AFFiNE changes a protected file (application ID, icons, updater, release script), the update stops and says so.
- If types, linter or tests fail, the update stops. `atlas` stays as it was.

### Take an official AFFiNE version back out

Use Settings → About → AFFiNE updates: choose the older version and press **Downgrade** ([how it works](UPSTREAM-SYNC.md)). The steps below are only for undoing a merge by hand.

1. Find the merge, then undo it:

   ```bash
   git log --oneline --grep "merge checked AFFiNE"
   ```

   ```bash
   git revert -m 1 <merge commit>
   ```

2. Set a version **higher** than the one that was published. Undoing the merge also set the number back, and no device takes a lower one:

   ```bash
   node tools/atlas/version.mjs 1.1.2
   ```

3. Commit, then build and publish as always (`npm run release`, `npm run release:publish`).

This does not help devices whose database the bad version already changed. For those, publish a fixed version.

**Before the next AFFiNE update** put the undone version back, because git counts it as merged:

```bash
git revert <the revert commit>
```

Without that, the changes of the undone version stay out of every later update, and nothing says so. In the test 13 of 14 files were missing, without one conflict. `upstream-sync.sh` now stops in this case and prints the command.

## What was tested, and how

All on 25 December 2026, in empty test folders. The installed app, its data and the signed-in emulator were not touched.

| Test                                                                                        | Result                          |
| ------------------------------------------------------------------------------------------- | ------------------------------- |
| Real 1.0.2 rpm → 1.1.0 → 1.2.0 → 1.1.0 with rpm and with dnf                                | pass                            |
| 1.1.0 → real 1.0.2 rpm: refused, then done with `dnf swap`                                  | pass                            |
| Real 1.0.2 deb → 1.1.0, with the workaround above; 1.1.0 → 1.2.0 → 1.1.0, remove            | pass                            |
| `apt install` of an older deb, and of 1.0.2 over 1.1.0 (`--simulate`)                       | pass                            |
| Data folder and keyring in a real Electron: old → new → old app, sign-in still readable     | pass                            |
| Drive folder shared by 1.0.2 and 1.1.0, both orders (simulated Drive)                       | pass                            |
| AFFiNE v0.27.5-beta.10 into the renamed code with the whole pipeline (types, linter, names) | pass                            |
| The same AFFiNE version taken back out, and the next one merged after it                    | pass, one fault found and fixed |
| Database of a newer version opened by this one (browser and native)                         | refused, message shown          |
| Doc with an unknown block, opened, edited, restarted                                        | pass                            |

On 29 December 2026 the switch itself ran with real AFFiNE versions: from v0.27.5 back to v0.27.5-beta.6 with every check, and back and forward again without a lost line. Which versions need a person is in the [sweep handoff](sweep/HANDOFF.md).

The packages in these tests had the real build settings but only a small stand-in for the program. Not tested: an update from inside the app from 1.0.2 to 1.1.0, because nothing is published yet, and Android with the signed packages.
