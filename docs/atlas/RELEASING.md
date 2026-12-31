# Publishing Atlas Wiki

Official releases run in [Publish Atlas Wiki](https://github.com/sairamg8/atlas-wiki/actions/workflows/atlas-release.yml)
on GitHub-hosted runners. Use the same Android signing key for every release.

1. Prepare a single release PR. Update the root, Electron and Android manifests
   together with `node tools/atlas/version.mjs X.Y.Z` when raising the version.
   Add `docs/atlas/release-notes/X.Y.Z.md` and link it from [the changelog](../../CHANGELOG.md).
   Describe changes, download names, upgrade steps and limitations. Use absolute
   links in the notes. Never commit signing files or private settings.
2. Merge after all 14 PR checks pass. Use a merge commit for fast verification.
   On `main`, **Atlas tests** checks that the PR tested the exact Git tree of
   its head and that the merge has the same tree. It verifies all 14 job names
   and results through GitHub Actions. If verified, the duplicate jobs skip.
   Squash merges, rebases, changed trees and missing evidence run the full suite.
   The release gate rechecks the successful main run and the 14 results before
   building and publishing. No PR artifacts or credentials enter the release.
3. A version increase on `main` automatically starts publication after all 14
   checks pass. Ordinary merges with an unchanged version publish nothing.
   Include the version bump and its matching release notes in the same PR.
   The runner checks both app manifests against the root version.
   For recovery or the first release from an existing version, use **Publish
   Atlas Wiki → Run workflow** on **main** with the exact version without a
   leading v. This publishes publicly after validation.
4. Check the [public release](https://github.com/sairamg8/atlas-wiki/releases)
   for the correct tag, notes, RPM, DEB, signed ARM64 APK, matching source
   archive and SHA256SUMS.txt. Follow [installation instructions](INSTALLING.md).

## Configuration and recovery

Restrict the GitHub environment named `release` to the branch `main`. Store
`ATLAS_GOOGLE_CLIENT_ID`, `ATLAS_GOOGLE_CLIENT_SECRET`, `ATLAS_ANDROID_KEYSTORE_BASE64`,
`ATLAS_ANDROID_KEYSTORE_PASSWORD`, `ATLAS_ANDROID_KEY_ALIAS` and
`ATLAS_ANDROID_KEY_PASSWORD` there. Only the Android build receives the signing
credentials. Google desktop client configuration is bundled into the app.
Keep a secure backup of the signing key outside GitHub.

The workflow checks the version and main SHA before building and publishing.
Linux and Android build separately. Linux runs the packaged app on a hidden
display with simulated Drive. Android verifies the application ID, version and
signing certificate. Publication verifies both checksum lists, identical source
archives and the uploaded assets before making the draft public.

If a build fails, inspect the failed step and rerun failed jobs for transient
errors. If main moved, start over from its new tested commit. If upload stopped
after creating a draft, inspect its target and assets before retrying.
The publisher refuses to overwrite an existing unrecognized draft. Never
replace a published version. Correct it with a higher version.
