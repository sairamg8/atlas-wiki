# Publishing Atlas Wiki

Official releases run in [Publish Atlas Wiki](https://github.com/sairamg8/atlas-wiki/actions/workflows/atlas-release.yml)
on GitHub-hosted runners. Use the same Android signing key for every release.

1. Prepare a single release PR. Update the root, Electron and Android manifests
   together with `node tools/atlas/version.mjs X.Y.Z` when raising the version.
   Add `docs/atlas/release-notes/X.Y.Z.md` and link it from [the changelog](../../CHANGELOG.md).
   Describe changes, download names, upgrade steps and limitations. Use absolute
   links in the notes. Never commit signing files or private settings.
2. Merge after all 19 PR checks pass. Use a merge commit for fast verification.
   On `main`, **Atlas tests** checks that the PR tested the exact Git tree of
   its head and that the merge has the same tree. It verifies all 19 job names
   and results through GitHub Actions. If verified, the duplicate jobs skip.
   Squash merges, rebases, changed trees and missing evidence run the full suite.
   The release gate rechecks the successful main run and the 19 results before
   building and publishing. No PR artifacts or credentials enter the release.
3. A version increase on `main` automatically starts publication after all 19
   checks pass. Ordinary merges with an unchanged version publish nothing.
   Include the version bump and its matching release notes in the same PR.
   The runner checks both app manifests against the root version.
   For recovery or the first release from an existing version, use **Publish
   Atlas Wiki → Run workflow** on **main** with the exact version without a
   leading v. This publishes publicly after validation.
4. Check the [public release](https://github.com/sairamg8/atlas-wiki/releases)
   for the correct tag, the notes and these eight files. Follow the
   [installation instructions](INSTALLING.md).
   - `Atlas-Wiki-X.Y.Z-1.x86_64.rpm`
   - `Atlas-Wiki_X.Y.Z_amd64.deb`
   - `Atlas-Wiki-X.Y.Z-linux-x64.AppImage`
   - `Atlas-Wiki-X.Y.Z-linux-x64.tar.gz`, the one to install
   - `Atlas-Wiki-X.Y.Z-windows-x64.exe`, not signed
   - `Atlas-Wiki-X.Y.Z-android-arm64.apk`, signed
   - `Atlas-Wiki-X.Y.Z-source.tar.gz`, the matching source code
   - `SHA256SUMS.txt`

## The AppImage and the tar.gz

[linux-packages.sh](../../tools/atlas/linux-packages.sh) makes both out of the
packaged app. The program that opens the AppImage is a pinned release of
[type2-runtime](https://github.com/AppImage/type2-runtime). Its address and its
checksum are at the top of that script. Change both together.

The **Desktop, reminders, editor** job runs
[verify-linux-packages.sh](../../tools/atlas/verify-linux-packages.sh) on every pull
request. It packages a small Electron app, checks restarts and argument handling,
and exercises installation, updates, rollback and removal. It also checks the
message displayed when the system blocks the AppImage sandbox. The script
requires a disposable GitHub-hosted runner because it changes `/opt` and a
kernel setting. The release workflow starts both packages with the real app.

## Manual package checks

The automated launch checks stop at the sign-in screen. Use a real account for
the following checks and keep account details out of reports.

- [ ] AppImage on Linux — sign in, sync, check reminders and restart from the
      app. Check the error message on a system that blocks user namespaces.
- [ ] Linux archive — check the menu entry, an `atlas-wiki://` link, updating
      and uninstalling. Switch from the rpm or deb and confirm that notes remain.
- [ ] Windows x64 — install, sign in, sync and check reminders.

## Local build

`npm run build:local` builds the Linux and Android packages and the source archive
into `releases/` and never publishes. `npm run build:local -- --desktop-only` skips
Android. The Windows installer is built only on GitHub.

The computer needs `xvfb-run` and `mksquashfs`. On Fedora they are in
`xorg-x11-server-Xvfb` and `squashfs-tools`. The build says so when one is missing.
It also downloads the program that opens the AppImage.

## Configuration and recovery

Restrict the GitHub environment named `release` to the branch `main`. Store
`ATLAS_GOOGLE_CLIENT_ID`, `ATLAS_GOOGLE_CLIENT_SECRET`, `ATLAS_ANDROID_KEYSTORE_BASE64`,
`ATLAS_ANDROID_KEYSTORE_PASSWORD`, `ATLAS_ANDROID_KEY_ALIAS` and
`ATLAS_ANDROID_KEY_PASSWORD` there. Only the Android build receives the signing
credentials. The Windows release caller must explicitly pass both Google values
to the [reusable workflow](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows).
Pull requests use test values. Google desktop client configuration is bundled into the app.
Keep a secure backup of the signing key outside GitHub.

The workflow checks the version and main SHA before building and publishing.
Linux, Windows and Android build separately. Linux runs the packaged app on a hidden
display with simulated Drive, then starts the AppImage and the installed tar.gz.
Windows installs its package and starts it. Android verifies the application ID, version and
signing certificate. Publication verifies all three checksum lists, identical source
archives and the uploaded assets before making the draft public.

If a build fails, inspect the failed step and rerun failed jobs for transient
errors. If main moved, start over from its new tested commit. If upload stopped
after creating a draft, inspect its target and assets before retrying.
The publisher refuses to overwrite an existing unrecognized draft. Never
replace a published version. Correct it with a higher version.
