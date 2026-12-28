# Configure your own Atlas Wiki checkout

## Run locally without Google

Use a full Git clone. A source archive is sufficient for reading the code, but
the AFFiNE update tools require Git history and a local branch named `atlas`.
Start in the repository root. Use the Node version in [.nvmrc](../../.nvmrc)
and the Yarn version in [package.json](../../package.json).

```sh
node --version
corepack enable
yarn install --immutable
yarn affine @affine/web dev
```

Open http://localhost:8080 in a separate browser profile. Create a test
workspace, add a note, reload the page and check that the note is still there.
Stop the server with Ctrl+C. The web build does not receive Google credentials.
Local editing does not require a Google account, Android keystore or release key.

## Optional Google Drive sync for native development

The desktop and Android clients share Google's device-code flow. Google
documents it for [limited-input devices](https://developers.google.com/identity/protocols/oauth2/limited-input-device).
Review the [native app guidance](https://developers.google.com/identity/protocols/oauth2/native-app)
before distributing a desktop or phone build. A working test sign-in does not
establish that this client type is appropriate for public distribution.

1. In your own [Google Cloud project](https://console.cloud.google.com/),
   enable Google Drive API. Configure the Google Auth Platform branding,
   audience and test users. Use a test account without production data.
2. The current implementation expects a **TVs and Limited Input devices**
   OAuth client. It requests `email` and
   `https://www.googleapis.com/auth/drive.file`. Use the same project and
   client on both test devices. A different project may lack access to files
   another app created.
3. Supply these variables to the build process. Both builds also accept
   plain `KEY=value` lines in a Git-ignored `.env.local` at the repository
   root. Environment variables take precedence. Keep real values out of
   commits, screenshots, logs and bug reports.

   ```sh
   export ATLAS_GOOGLE_CLIENT_ID='replace-with-your-client-id'
   export ATLAS_GOOGLE_CLIENT_SECRET='replace-with-your-client-secret'
   ```

4. Rebuild the Android client after changing either value. Electron also reads
   process environment variables at launch. The compiled clients can expose
   bundled OAuth values. Never put a service account key, user token or
   release signing key in either variable.
5. Open Settings → Workspace → Storage. Start sign-in, follow the URL shown
   by the app and enter the code in Google's page. Check the account before
   granting access. Create a disposable note and check that it arrives on a
   second device. Edit it offline and reconnect to verify both directions.

If sign-in reports a missing client, check that both variables reached the
native build. If Google denies access, check the test-user list, client type
and enabled API. Never paste a live device code into an issue.

## Follow AFFiNE releases

Keep `origin` pointed at your own repository. Inspect the upstream URL first.
If `upstream` is absent, add it once with the command below.

```sh
git remote add upstream https://github.com/toeverything/AFFiNE.git
git remote get-url upstream
git branch --list atlas
tools/atlas/upstream-sync.sh dry-run
```

The dry run uses the local `atlas` tip even if another branch is checked out.
It fetches upstream tags and uses a temporary worktree. Read
`.atlas-sync/status.json` and `.atlas-sync/conflicts.txt` after a stop.
Do not select a whole side of a conflict automatically. Check the editor
behavior, retained removals and product identity before accepting changes.
The [update guide](UPSTREAM-SYNC.md) explains the review and automatic modes.
The desktop **Update** action can merge, build and publish a release.

The Linux timer stores the checkout's absolute path. After moving the checkout,
run `tools/atlas/install-timer.sh` from the new location if you use the timer.
Verify with `systemctl --user cat atlas-upstream.service` and
`systemctl --user list-timers atlas-upstream.timer`. Rebuild the desktop app
to refresh its embedded checkout path.

## Before distributing a fork

The repository name, installed application identity and update server are
separate. Atlas Wiki retains `com.tessera.atlas.app` for existing installations.
An independent fork should choose its own application identity, signing keys,
update feed and publishing destination before shipping. Check
[release configuration](UPDATER-PLAN.md), [the publisher](../../tools/atlas/publish-release.mjs)
and [the client feed](../../packages/frontend/core/src/modules/atlas-update/index.ts).
Do not run the release publisher against the original project's repository.

Read the [root license](../../LICENSE) and [MIT terms](../../LICENSE-MIT).
Review third-party licenses, including the AGPL dependencies in Cargo.lock. Verify
which terms apply to your distribution and retain applicable notices.
