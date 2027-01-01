# Installing Atlas Wiki

Open [Atlas Wiki releases](https://github.com/sairamg8/atlas-wiki/releases) and expand **Assets** for your version. Choose one installer and download `SHA256SUMS.txt` from the same release. [Check the download](#checking-a-download) before opening it.

The first public release was 1.1.2. The AppImage and installable archive start with 1.1.4. For Tessera Atlas 1.0.2, follow the [migration steps](#from-tessera-atlas-102).

## Choose your download

| System                                   | File                                      | Install                                           |
| ---------------------------------------- | ----------------------------------------- | ------------------------------------------------- |
| Fedora, RHEL, openSUSE                   | `Atlas-Wiki-<version>-1.x86_64.rpm`       | `sudo dnf install ./Atlas-Wiki-*.x86_64.rpm`      |
| Debian, Ubuntu and systems based on them | `Atlas-Wiki_<version>_amd64.deb`          | `sudo apt install ./Atlas-Wiki_*_amd64.deb`       |
| Linux x86-64, portable                   | `Atlas-Wiki-<version>-linux-x64.AppImage` | make it executable and start it                   |
| Linux x86-64, system-wide                | `Atlas-Wiki-<version>-linux-x64.tar.gz`   | unpack it, then `sudo ./install.sh` in its folder |
| Windows, x64                             | `Atlas-Wiki-<version>-windows-x64.exe`    | open the file                                     |
| Android 8 or later, ARM64                | `Atlas-Wiki-<version>-android-arm64.apk`  | open the file on the phone                        |

- Prefer the rpm or deb when available. On Ubuntu, [sandbox restrictions](#the-appimage-does-not-start-on-ubuntu) can prevent the AppImage from starting.
- `Atlas-Wiki-<version>-source.tar.gz` is **not** for installing. It has only the source code. The one to install has `linux-x64` in its name.
- Linux builds target x86-64 systems with glibc, GTK 3 and NSS. They do not support musl-only systems such as standard Alpine Linux.
- Run the commands in a folder containing one version. If you have several, replace each `*` with the exact version.

Atlas updates manually. Quit the app and follow the update steps for your package. Updating in place keeps workspaces, todos, habits, settings, Google sign-in and the Drive folder.

## rpm: Fedora, RHEL, openSUSE

- **Install:** `sudo dnf install ./Atlas-Wiki-*.x86_64.rpm` in the folder of the download. On openSUSE use `sudo zypper install` with the same file. It asks before it installs a package without a signature.
- **Update:** the same command with the newer file.
- **Remove:** `sudo dnf remove atlas-wiki`, on openSUSE `sudo zypper remove atlas-wiki`. Your notes stay.

## deb: Debian, Ubuntu

- **Install:** `sudo apt install ./Atlas-Wiki_*_amd64.deb` in the folder of the download.
- **Update:** the same command with the newer file.
- **Remove:** `sudo apt remove atlas-wiki`. Your notes stay.

## AppImage: one file, no root

Save the file where you want to keep it. Make it executable and start it from a terminal.

```bash
chmod +x Atlas-Wiki-*-linux-x64.AppImage
./Atlas-Wiki-*-linux-x64.AppImage
```

- The AppImage adds no menu entry. For `atlas-wiki://` links, choose a package that registers a desktop launcher. Google sign-in uses a browser and a code.
- **Update:** quit Atlas, verify the new file, make it executable and start it. You can then delete the old file.
- **Remove:** delete the file. Your notes stay.

## Install the tar.gz system-wide

Unpack the verified archive into a fresh folder. Run the installer from that folder.

```bash
tar -xzf Atlas-Wiki-*-linux-x64.tar.gz
cd Atlas-Wiki-*-linux-x64/
sudo ./install.sh
```

Start "Atlas Wiki" from the menu or with `atlas-wiki`. You may delete the unpacked folder. The installer creates these files and folders.

| What           | Where                                              |
| -------------- | -------------------------------------------------- |
| The app        | `/opt/atlas-wiki`                                  |
| The command    | `/usr/local/bin/atlas-wiki`                        |
| The menu entry | `/usr/local/share/applications/atlas-wiki.desktop` |

- **Update:** quit Atlas, then unpack the new version and run its `install.sh` in the same way.
- **Remove:** `sudo /opt/atlas-wiki/install.sh --uninstall`. Your notes stay.
- The script stops if the rpm or the deb is installed. Update that one, or remove it first.
- Run Atlas as your regular user. Only the installer and uninstaller need `sudo`.

## Windows

**Install:** open `Atlas-Wiki-<version>-windows-x64.exe`. It needs no administrator, because it installs only for you, under `%LOCALAPPDATA%\AtlasWiki`.

The installer is unsigned. If Windows warns you about the publisher, confirm the file came from the official release and [compare the checksum](#checking-a-download). Stop if the source is uncertain or the checksum differs.

- **Update:** quit Atlas, then open the newer installer. It goes over the installed version.
- **Remove:** in the Settings of Windows, under Apps. Your notes stay in `%APPDATA%\AtlasWiki`.

## Android

- **Install:** open the APK on the phone. Android may ask whether the browser or the file manager is allowed to install apps.
- **Update:** open the newer APK. It goes over the installed app and the notes stay.
- **Remove:** like any app. Android then deletes the notes on the phone too. Let Drive finish its sync or make a backup first.

## Where your data is

| System  | Folder                   |
| ------- | ------------------------ |
| Linux   | `~/.config/AtlasWiki`    |
| Windows | `%APPDATA%\AtlasWiki`    |
| Android | in the app, on the phone |

A Linux computer that had version 1.0.2 keeps using `~/.config/TesseraAtlas`. Removing the app on Linux or Windows does not delete this folder. Delete it by hand only if you want to lose the notes on this computer.

## Changing the kind of package on Linux

The rpm, the deb, the AppImage and the tar.gz use the same data folder. You can change from one to another and keep everything:

1. Quit Atlas.
2. Remove the old package as described in its section.
3. Install the new one.

Have only one kind installed. Two of them can have different versions, and then the menu and the command may start different ones.

## Checking a download

Download `SHA256SUMS.txt` into the same folder. The Linux and Windows packages are unsigned. A matching checksum verifies that the file matches the published list. It cannot identify the publisher.

On Linux, check that the exact file you downloaded appears with `OK`. Missing files are skipped.

```bash
sha256sum --ignore-missing -c SHA256SUMS.txt
```

On Windows, print the checksum in PowerShell and compare it with the line of the file in `SHA256SUMS.txt`. Replace `1.1.4` with your version. Letter case does not matter.

```powershell
Get-FileHash .\Atlas-Wiki-1.1.4-windows-x64.exe -Algorithm SHA256
```

## If it does not work

### Fedora: a file in /usr/lib/.build-id conflicts

```text
file /usr/lib/.build-id/... conflicts with file from package upnote-...
```

The 1.1.2 rpm included debug links also owned by UpNote. Leave UpNote installed. Use the Atlas Wiki rpm for 1.1.3 or later, which omits these links. Do not force the conflicting installation.

### Fedora: "skipped OpenPGP checks"

`Warning: skipped OpenPGP checks for 1 package` means dnf skipped signature verification. The Atlas rpm is unsigned. This warning is separate from the file conflict above. Download from the official release and [compare the checksum](#checking-a-download).

### The AppImage does not start on Ubuntu

Some systems, including Ubuntu 24.04 with its default restrictions, can block the [user namespaces needed by Electron AppImages](https://docs.appimage.org/user-guide/troubleshooting/electron-sandboxing.html). Install the deb or use the tar.gz installer.

Do not start Atlas with `--no-sandbox`. That takes away the protection against web pages that are embedded in notes.

### The AppImage says that FUSE is missing

The AppImage needs FUSE to mount its files. If FUSE is missing or unavailable, use the installable `linux-x64.tar.gz`, rpm or deb.

### "error while loading shared libraries"

Start Atlas from a terminal to see which library is missing. Install the matching package from your distribution.

### Something else

Look at the [known bugs](KNOWN-BUGS.md), then [report the problem](https://github.com/sairamg8/atlas-wiki/issues/new/choose) with your system, the file that you installed and the version.

## From Tessera Atlas 1.0.2

- The new rpm or deb removes the old package by itself and keeps its data. Then start "Atlas Wiki" from the menu. A pinned icon of Tessera Atlas no longer works: pin the new one.
- The AppImage and the tar.gz do not remove it. Do that first: `sudo dnf remove tessera-atlas` or `sudo apt remove tessera-atlas`. They use its data too.
- A computer that has the folder `~/.config/TesseraAtlas` keeps using it, and a Drive that has the folder "Tessera Atlas Sync" keeps that name, so nothing has to move. You may rename the folder in Drive once every device has 1.1.0 or later.
- Only for the 1.0.2 **deb**: its own removal script stops the new one. This gets it out of the way, then install the new deb again:

```bash
sudo touch /usr/share/metainfo/affine.metainfo.xml
```

## An older version

There is no button for it. On Linux an older package can be installed by hand:

- **rpm:** `sudo dnf downgrade ./Atlas-Wiki-<old>-1.x86_64.rpm`
- **deb:** `sudo apt install --allow-downgrades ./Atlas-Wiki_<old>_amd64.deb`
- **AppImage:** start the older file.
- **tar.gz:** run the `install.sh` of the older version. It replaces the installed one.

Back up your data before downgrading. Android normally blocks installation of an older APK. If a newer version changed the database, the older one does not open it, changes nothing and says why.

## What keeps its old name

Changing one of these would lose data or the installed app:

- the Android application ID `com.tessera.atlas.app` and its signing key
- names of storage keys, databases, events and Android notification channels
- block names such as `affine:page` and the `.affine` file format
- the keys of todos such as `TES-12`, because people know and use them

The credits in About and in the README and the license files stay, because the MIT license of the AFFiNE code asks for them.
