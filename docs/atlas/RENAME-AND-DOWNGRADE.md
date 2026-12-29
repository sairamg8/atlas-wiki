# Name change, update and downgrade

State: 29 December 2026. Version 1.1.0 is the first one called Atlas Wiki. It is not released yet. Up to 1.0.2 the app was called Tessera Atlas.

| Question                                                   | Answer                                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Does the update from Tessera Atlas keep my data?           | Yes: workspaces, todos, settings, Google sign-in and the Drive folder.                                        |
| Can I go back to Tessera Atlas 1.0.2?                      | Yes, with one special command on Linux. On Android only by uninstalling, which deletes the data of the phone. |
| Can I go back from one Atlas Wiki version to an older one? | Yes on Linux: Settings → About → **Go back…**. For phones the older code is released under a new number.      |
| What if the newer one did change the database?             | The older one does not open it, changes nothing and says why.                                                 |
| Can an update of AFFiNE break Atlas Wiki?                  | No. Atlas Wiki is its own app and never takes one.                                                            |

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

- Code names such as `@affine/*`: nobody sees them, and saved docs use some of them.
- The words "Built on AFFiNE" in About, the license files and the credits in the README. The MIT license asks for them.
- Links to AFFiNE in screens that Atlas Wiki never opens, such as sign-in, shared pages and meetings (macOS and Windows).

The app asks no AFFiNE server for anything. The check before a release lists every address that the running app asks for, and stops at an unknown one.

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

**In the app (Linux):** Settings → About → **Go back…**. The app gets the version before this one, checks its signature, asks for the password and starts again as that version. Docs, todos, habits, settings and the Google sign-in stay. The app does not ask at once to update again; the **Update** button stays in Settings → About.

Which version that is stands in the signed `latest.json` of the installed one (`previous`). It is there only when the release check started both versions with the same data, there and back.

**For every device, phones too:** Android never installs a lower number. So the complete code of the older version is released again under a new, higher number:

```bash
node tools/atlas/release-earlier.mjs 1.2.0
```

Then build and publish as always (`npm run release`, `npm run release:publish`). `git revert` of that commit brings the later code back.

**By hand,** when the app does not start any more:

| From → to                        | Fedora                                                        | Debian, Ubuntu                                                     |
| -------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ |
| Atlas Wiki → an older Atlas Wiki | `sudo dnf downgrade ./Atlas-Wiki-<old>-1.x86_64.rpm`          | `sudo apt install --allow-downgrades ./Atlas-Wiki_<old>_amd64.deb` |
| Atlas Wiki → Tessera Atlas 1.0.2 | `sudo dnf swap atlas-wiki ./Tessera-Atlas-1.0.2-1.x86_64.rpm` | `sudo apt install ./Tessera-Atlas_1.0.2_amd64.deb`                 |

The 1.0.2 deb ends every installation with an error, because its `postinst` script is wrong. That is not caused by going back.

## When a newer version changed the data

| Kind of change                                 | What an older version does                                                                       | Data                                              |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| New step in the database (desktop, Android)    | Does not open it: `migration 6 was previously applied but is missing in the resolved migrations` | unchanged                                         |
| New step in the database (browser)             | Does not open it: `The requested version (3) is less than the existing version (4).`             | unchanged                                         |
| A block type or block version it does not know | Opens the doc and hides that block                                                               | the block stays, also after an edit and a restart |
| A tab with a kind of page it does not know     | Starts, the tab has no icon. 1.0.2 and older did not start at all                                | unchanged                                         |
| Files in Drive written by the newer version    | Reads what it knows. Todos: refuses a file of an unknown format and does not overwrite it        | unchanged                                         |

Up to 1.0.2 the first two showed grey bars forever. Since 1.1.0 a message says "This workspace cannot be opened", why, and what to do. The version you go back to has to have this message, so 1.0.2 still shows the bars.

Atlas 1.0.2 and 1.1.0 use the same five database steps. Going back between them is safe. A version with a new step cannot be released as it is: the check before the release goes back to the public version with the same data, and that fails.

## What was tested, and how

All on 25 December 2026, in empty test folders. The installed app, its data and the signed-in emulator were not touched.

| Test                                                                                    | Result                 |
| --------------------------------------------------------------------------------------- | ---------------------- |
| Real 1.0.2 rpm → 1.1.0 → 1.2.0 → 1.1.0 with rpm and with dnf                            | pass                   |
| 1.1.0 → real 1.0.2 rpm: refused, then done with `dnf swap`                              | pass                   |
| Real 1.0.2 deb → 1.1.0, with the workaround above; 1.1.0 → 1.2.0 → 1.1.0, remove        | pass                   |
| `apt install` of an older deb, and of 1.0.2 over 1.1.0 (`--simulate`)                   | pass                   |
| Data folder and keyring in a real Electron: old → new → old app, sign-in still readable | pass                   |
| Drive folder shared by 1.0.2 and 1.1.0, both orders (simulated Drive)                   | pass                   |
| Database of a newer version opened by this one (browser and native)                     | refused, message shown |
| Doc with an unknown block, opened, edited, restarted                                    | pass                   |

On 29 December 2026, with the real app in its real packages (`tools/atlas/app-check`), a simulated Google Drive and a throwaway signing key:

| Test                                                                                                         | Result                                           |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| 1.1.0 → 1.2.0 → 1.1.0 with the same data and a second device: every doc, todo, habit, folder, tag, screen    | pass                                             |
| The installed app: **Update** pressed, then **Go back…** pressed, installed by the real `apt-get`            | pass, 10 of 10 things there, no errors           |
| Up, back and up again with the real `rpm` and the real `apt-get`                                             | pass, no file of the other version left          |
| Three hidden faults that types, linter and tests did not see: sync off, menu entries hidden, app not started | each one stopped by the check before the release |

Not tested: Android with the signed packages, because nothing is published yet.
