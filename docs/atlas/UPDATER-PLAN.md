# Atlas Wiki releases and updates

Use Node 22. Start with a clean committed tree, the local Android release
keystore and Google configuration in `.env.local`, and the private update key
in `.keys/atlas-update.pem`. Back up both signing keys securely. The public
verification key is pinned in `tools/atlas/update-public.txt`.

1. For a release run `node tools/atlas/version.mjs patch` (or
   supply a higher X.Y.Z) and commit the version files. Android derives its version code from the same
   version, with three decimal digits each for the minor and patch components.
2. Run `npm run release` to create Linux RPM and DEB, signed Android ARM64 APK,
   a matching source archive, checksums and a signed `latest.json`.
   Before it builds, every check of the code has to pass (`tools/atlas/all-tests.sh`).
   Then the packaged app itself is started (`tools/atlas/app-check/run.mjs`): the
   public version, the new one and the public one again, with the same data, a
   second device and a stand-in for Google. Every screen, doc, todo and habit has
   to be there, and the app may ask only Google and GitHub. One error, and there
   is no release. It runs on a hidden
   screen, which needs `xvfb-run` (Fedora: `sudo dnf install xorg-x11-server-Xvfb`).
   Check the packages locally. A partial build only advertises the platforms it built.
3. Run `npm run release:publish` on a machine where `gh` is signed in (the
   Fedora host). It checks every package against `latest.json`, creates a
   draft release `v<version>` on the public releases-only repository
   `sairamg8/tessera-atlas-releases` with the RPM, DEB and APK, uploads
   `latest.json` last and only then publishes the release as latest.
   `npm run release:publish -- --dry` prints the plan without uploading.
   It stops when another version became public since the check.
   The source archive, private keys and local environment are never uploaded.
4. The apps read
   `https://github.com/sairamg8/tessera-atlas-releases/releases/latest/download/latest.json`
   by default (`DEFAULT_FEED` in `packages/frontend/core/src/modules/atlas-update/index.ts`).
   GitHub answers with redirects; both clients follow at most five, over
   HTTPS, and only to `github.com`, `objects.githubusercontent.com` and
   `release-assets.githubusercontent.com` (`REDIRECT_HOSTS` in
   `apps/electron/src/main/atlas-update.ts`, `UpdateRedirects.kt` on Android).
   Automatic checks are on by default: 15 seconds after startup and every six
   hours while the app is open. A newer version is downloaded by itself, and the
   app asks before it installs it; there is no setting to turn this off or to use another feed. Only a
   newer signed Atlas release is eligible.
   Version 1.0.1 and older cannot follow redirects: install 1.0.2 by hand once.

The native clients check the signed metadata, file size and SHA-256 digest,
then recheck downloaded bytes before handing them to the system installer.
Linux tries the package without privileges first, then installs it behind the
system's password prompt and restarts. A refused prompt does not come back until
the next start, in any tab. A download only fails when no data arrives for a
minute.
Android may request permission to install packages from this app. Its settings
page opens once per app start. The update continues when the app comes back to
the foreground with the permission granted; without it, Settings → About says
what to allow and nothing opens again. The system handles final approval. Its
installer opens once per version and app start, only while the app is on screen.
Keep the same signing identities and package IDs across releases.

Atlas Wiki never takes a version of AFFiNE. An update is always one complete,
checked Atlas version, and so is [the way back](RENAME-AND-DOWNGRADE.md#go-back-to-an-older-version).
