# Making a release

Use Node 22. Start with a clean committed tree, and with the Android release
keystore and the Google configuration in `.env.local`. Back up the keystore: a
phone accepts a new version only with the same key.

Before building, write `docs/atlas/release-notes/X.Y.Z.md` and link it from
[the changelog](../../CHANGELOG.md). Cover user-visible changes, package names,
upgrade steps and known limitations. Use absolute links for GitHub Releases.
Commit the notes with the version. Publication reads the matching file from
HEAD and appends the source archive name. Missing or empty notes stop publication.
Review the dry run before publishing. A retry reuses its original draft body.

1. If the manifests already name the intended unpublished version, keep it.
   Otherwise raise the version with `node tools/atlas/version.mjs patch` (or a higher X.Y.Z)
   and commit the files. Android gets its version code from the same number.
2. `npm run release` makes the Linux RPM and DEB, the signed Android ARM64 APK, a
   source archive and `SHA256SUMS.txt` in `releases/`. Before it builds, every
   check of the code has to pass (`tools/atlas/all-tests.sh`). Then the packaged app
   itself is started (`tools/atlas/app-check/run.mjs`): the public version, if there
   is one, and then the new one with the same data, a second device and a stand-in
   for Google. Every screen, doc, todo and habit has to be there, and the app may ask
   only Google. One error, and there is no release. It runs on a hidden screen, which
   needs `xvfb-run` (Fedora: `sudo dnf install xorg-x11-server-Xvfb`).
3. `npm run release:publish`, where `gh` is signed in, checks every file against
   `SHA256SUMS.txt`, uploads them to a draft release `v<version>` of
   `sairamg8/atlas-wiki` and makes it public only when all of them are there.
   `npm run release:publish -- --dry` prints the plan without uploading. The keys and
   the local settings are never uploaded.

The app does not look for new versions and cannot change its own version. People
[install a new package](INSTALLING.md) over the one they have.

Keep the signing key of Android and the package names.
