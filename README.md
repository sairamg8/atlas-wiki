# Atlas Wiki

Notes, canvases, todos and habits in one app for Linux and Android. Everything is
stored on your device and works offline. If you connect a Google account, your
workspaces sync through your own Google Drive. There is no Atlas server, no Atlas
account and no telemetry.

## What it does

- **Docs, whiteboards and databases:** AFFiNE's block editor, with folders, tags,
  collections, journals and templates.
- **Canvas:** infinite canvases in folders, with their own trash.
- **Todos:** tasks with due dates, reminders, repeats, focus and break timers.
- **Habits:** daily and weekly habits with reminders, streaks and a year view.
- **Google Drive sync:** every workspace, the todos and the habits, in one folder
  in your Drive. Desktop and phone share the same data.

## Install

Packages are in the
[releases of this repository](https://github.com/sairamg8/atlas-wiki/releases):

| System             | File                               | Command                                   |
| ------------------ | ---------------------------------- | ----------------------------------------- |
| Fedora, RHEL, SUSE | `Atlas-Wiki-<version>-1.x86_64.rpm` | `sudo dnf install ./Atlas-Wiki-*.rpm` |
| Debian, Ubuntu     | `Atlas-Wiki_<version>_amd64.deb` | `sudo apt install ./Atlas-Wiki_*.deb` |
| Android (arm64)    | `Atlas-Wiki-<version>-android-arm64.apk` | open the file on the phone |

Versions up to 1.0.2 were called Tessera Atlas. The new package replaces the old
one and keeps its data, its sign-in and its Drive folder. See
[Installing Atlas Wiki](docs/atlas/INSTALLING.md).

## Contribute

[Report a bug or suggest a feature](https://github.com/sairamg8/atlas-wiki/issues/new/choose)
or read the [contribution guide](CONTRIBUTING.md) to get started.

## Develop

[Configure your own checkout](docs/atlas/CONFIGURATION.md) for offline development
and optional Drive sync.

Node 22 and the bundled Yarn are needed, and Rust for the native module.

```sh
corepack enable
yarn install --immutable
yarn affine @affine/web dev
```

| Document                                          | Content                                             |
| ------------------------------------------------- | --------------------------------------------------- |
| [AFFINE-UPDATES.md](docs/atlas/AFFINE-UPDATES.md) | Checking upstream changes and preserving Atlas fixes |
| [REMOVED.md](docs/atlas/REMOVED.md)               | What was taken out of AFFiNE and why                |
| [RELEASING.md](docs/atlas/RELEASING.md)           | Building and publishing a release                   |
| [ANDROID-SYNC.md](docs/atlas/ANDROID-SYNC.md)     | Android and Drive sync checks                       |
| [KNOWN-BUGS.md](docs/atlas/KNOWN-BUGS.md)         | Open bugs and checks                                |

## Credits and license

Atlas Wiki is built on [AFFiNE](https://github.com/toeverything/AFFiNE) and its
editor [BlockSuite](https://github.com/toeverything/blocksuite) by Toeverything
and their contributors. It is a separate project that goes its own way: it takes no
new AFFiNE versions and uses no AFFiNE server. AFFiNE's makers do not support or
endorse it, and the AFFiNE name and logo belong to them. Code names such as
`@affine/*` come from there.

The licenses of the AFFiNE code are unchanged: see [LICENSE](LICENSE) and
[LICENSE-MIT](LICENSE-MIT).
