# Installing Atlas Wiki

Atlas Wiki 1.1.2 is the first public release. It replaces earlier 1.1.0 and 1.1.1 builds. Up to 1.0.2 the app was called Tessera Atlas.

| System         | Command                                      |
| -------------- | -------------------------------------------- |
| Fedora         | `sudo dnf install ./Atlas-Wiki-*.x86_64.rpm` |
| Debian, Ubuntu | `sudo apt install ./Atlas-Wiki_*_amd64.deb`  |
| Android        | open the APK on the phone                    |

A newer package goes over the installed one in the same way. Workspaces, todos, habits, settings, the Google sign-in and the Drive folder stay. The app itself never looks for a new version and never changes its own.

## From Tessera Atlas 1.0.2

- The new package removes the old one by itself and keeps its data. Then start "Atlas Wiki" from the menu. A pinned icon of Tessera Atlas no longer works: pin the new one.
- A computer that has the folder `~/.config/TesseraAtlas` keeps using it, and a Drive that has the folder "Tessera Atlas Sync" keeps that name, so nothing has to move. You may rename the folder in Drive once every device has 1.1.0 or later.
- Only for the 1.0.2 **deb**: its own removal script stops the new one. This gets it out of the way, then install the new deb again:

```bash
sudo touch /usr/share/metainfo/affine.metainfo.xml
```

## An older version

There is no button for it. An older package can be installed by hand (`sudo dnf downgrade ./Atlas-Wiki-<old>-1.x86_64.rpm`, `sudo apt install --allow-downgrades ./Atlas-Wiki_<old>_amd64.deb`). Android never installs a lower version. If a newer version changed the database, the older one does not open it, changes nothing and says why.

## What keeps its old name

Changing one of these would lose data or the installed app:

- the Android application ID `com.tessera.atlas.app` and its signing key
- names of storage keys, databases, events and Android notification channels
- block names such as `affine:page` and the `.affine` file format
- the keys of todos such as `TES-12`, because people know and use them

The credits in About and in the README and the license files stay, because the MIT license of the AFFiNE code asks for them.
