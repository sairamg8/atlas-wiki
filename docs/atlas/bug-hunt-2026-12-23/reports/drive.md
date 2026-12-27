> **Checked on 23 December 2026.** Tests F1 to F10 were run a second time and fail for the stated reason. F11 and the controls C2 and C6 gave the same values again. The code was read for every finding. Findings 1 and 3 are rated medium in RESULTS.md, because the device that has the attachment keeps it. IDs there: D1 to D11.
>
> **Fixed since:** finding 4 in `d9559ed043`, 1, 2 and 3 in `98e7708a71`, 5 in `b09c2456be`, 6 and 7 in `d095a1a3a3`, 8 in `5ebfd71648`.

# Drive sync hunt: final report

There are 11 findings: 3 high, 5 medium and 3 low. All are reproduced against the fake Drive, on commit 5ca3998270. No tracked file changed.

- **Specs and logs:** `<repo>/.atlas-sync/resume/bug-hunt-2026-12-23/drive/`. Main output is in `repro.log`, control output in `controls.out`.
- **How to read results:** F1 to F10 assert the correct behaviour, so they fail on this code. The specs in `controls.spec.ts` (C2, C6, F11) only record values, so "passed" there means nothing.
- **Path short forms:** `nbstore/` is `packages/common/nbstore/src/`, `core/` is `packages/frontend/core/src/`.

## High

**F1. After switching Google accounts, existing attachments are never uploaded to the new account.**

- **Where:** `nbstore/sync/blob/peer.ts:283` (also `:181`). The "uploaded" mark is stored under the fixed peer id `gdrive`, set at `core/modules/workspace-engine/impls/local.ts:588-603`. It is not tied to an account.
- **Trigger:** Sync a workspace with an image on account A, sign out, sign in as B.
- **User sees:** Nothing wrong on this device. The notes reach account B but the images do not, so other devices on B have missing images.
- **Evidence:** REPRODUCED, `account-and-delete.spec.ts` F1, after one more 15 s upload round: `F1 account B holds [ 'note' ] local [ 'photo' ]`.
- **Also likely (TRACED):** The same happens if the user deletes the "Tessera Atlas Sync" folder in Drive, because the marks survive.
- **Fix:** Include the account in the sync-metadata peer id. A smaller option for attachments: when the remote has an index (`hasIndexedBlob`), upload any blob missing from it instead of trusting the mark. That option would bring back attachments deleted elsewhere, so settle it together with F3.

**F3. Permanently deleting an unused attachment never deletes it from Drive, and it comes back.**

- **Where:** `core/modules/workspace-engine/impls/local.ts:511-528` deletes from local storage only (`:524`). `core/modules/workspace/entities/engine.ts:111` then downloads every Drive attachment missing locally each time the workspace opens.
- **Trigger:** Settings, workspace storage, delete unused attachments, then reopen the workspace.
- **User sees:** Deleted files return and Drive space is never freed.
- **Evidence:** REPRODUCED at storage level (not through the settings UI), F3: `local after delete 0 Drive [ 'photo' ] local after reopen [ 'photo' ]`.
- **Related to 22 December finding 6:** That fix is in `GDriveBlobStorage.delete` (`nbstore/impls/gdrive/blob.ts:144`). I found no production caller, so users do not benefit from it yet.
- **Fix:** Send a permanent delete to the Drive storage too, and queue it when offline, as doc deletes already are. Then recheck `blob.ts:102`: `set()` skips the upload when a stale index still lists a file another device deleted.

**F4. A large attachment can never upload on a normal uplink; it restarts from zero forever.**

- **Where:** `nbstore/impls/gdrive/drive-request.ts:89-95` applies a fixed 45 s limit to every request, including the single PUT that carries the whole file (`drive-client.ts:151`).
- **Trigger:** Any file needing more than 45 s: about 11 MB at 2 Mbit/s or 56 MB at 10 Mbit/s. The app allows files up to 2 GB.
- **User sees:** "The operation was aborted due to timeout", with the full upload repeated about 15 s after each failure. This uses data without end.
- **Evidence:** REPRODUCED in real time, 12 MB at a simulated 2 Mbit/s, `network.spec.ts` F4: `puts: 3, ends: [ 'TimeoutError after 45 s', 'TimeoutError after 45 s' ], onDrive: false`.
- **Downloads (TRACED only):** They use the same signal, which also covers reading the body, so large files should fail the same way on slow links.
- **Fix:** For content transfers, use a timeout that resets on progress or scales with size. Uploading in resumable chunks would also avoid restarting from zero.

## Medium

**F2. An edit made while on account B does not reach account A after switching back, although both devices report "synced".**

- **Where:** `nbstore/sync/doc/peer.ts:1145-1148` picks pull-only because the "pushed" clock, recorded for B, looks current. `jobs.pull` (`:842-881`) never checks whether the local copy is ahead.
- **Trigger:** Sync on A, switch to B, edit a note, switch back to A.
- **User sees:** Other devices on A keep the old text with no error.
- **Evidence:** REPRODUCED, F2: `pc { text: 'two' } phone { text: 'one' } both report synced`. Control C2 shows it heals when the same note is next edited: before `{"a":"1"}`, after `{"a":"1","b":"2","c":"3"}`.
- **Fix:** Same as F1: account-scoped metadata.

**F5. A workspace whose Drive listing takes over 15 s never connects.**

- **Where:** `nbstore/connection/connection.ts:35` and `:102` (15 s limit). `GDriveConnection` (`nbstore/impls/gdrive/connection.ts:54`) does not raise it, although `space.open` lists the entire workspace inside it.
- **Trigger:** Many update files, a slow link, or a rate-limited listing (the retry waits alone can total 12 s). Each attempt restarts at page 1.
- **User sees:** "connecting timeout" repeatedly, with no sync.
- **Evidence:** REPRODUCED with synthetic paging of 12 pages at 1.5 s, F5: `after 5 min { status: 'error', pages: 81 ...`. I did not measure real Drive page times, so how often this happens is unknown.
- **Fix:** Raise `connectingTimeout` for this connection, or reset it after each page.

**F6. One upload that keeps failing stops all other pending notes from downloading.**

- **Where:** `nbstore/sync/doc/peer.ts:1484-1487` rethrows any error not tied to a single doc. `mainLoop` (`:1036-1096`) then drops all queued work and restarts 5 s later.
- **Trigger:** Drive is full (403 `storageQuotaExceeded`), this device has one unsent edit, and other notes still need downloading.
- **User sees:** The raw quota error, and notes that never arrive although downloading would still work.
- **Evidence:** REPRODUCED, F6: `after 45 s { downloaded: 0, of: 30, uploadsTried: 9 }`.
- **Cause settled:** It is the failed upload, not slow requests. With the same 80 ms delay per request and a working upload, all 30 arrive (`C6 z-pending 0 downloaded 30`). With the 403, none arrive even when the failing doc's id sorts the other way (`C6 0-pending 403 downloaded 0`).
- **Not tested:** Whether a note the user has open still downloads; it has higher priority and may.
- **Fix:** Treat a failed push as an error on that doc with its own delayed retry, and let pulls continue.

**F7. One note file that cannot be downloaded blocks attachments from other devices.**

- **Where:** `nbstore/impls/gdrive/space.ts:224-225`: `if (errors.length) throw errors[0]` runs before `applyBlobListing`.
- **Trigger:** One changed doc file fails on every download, for example a permanent 403, or an F4 timeout on a large snapshot.
- **User sees:** A permanent sync error, and new images from other devices do not load.
- **Evidence:** REPRODUCED with an injected 403, F7: `failedPolls: 25, of: 25, listed: [], got: 'ERROR Google Drive request failed (403 )...`.
- **Fix:** Call `applyBlobListing` before throwing. Keep the throw, so the watermark still does not advance.

**F8. When Google revokes or expires the sign-in, the app stays "signed in" and never asks for a new one.**

- **Where:** `packages/frontend/apps/android/src/gdrive/account.ts:148`. Desktop has the same check at `packages/frontend/apps/electron/src/main/gdrive/index.ts:159` (TRACED). Both search the message for `invalid_grant`, but `nbstore/impls/gdrive/oauth.ts:175` builds the message from `error_description` and drops the code.
- **Trigger:** The refresh token is revoked or expired.
- **User sees:** "Signed in as…" beside an error, with only a "Sign out" button. Sync keeps failing until they sign out and in again.
- **Evidence:** REPRODUCED on the Android module, F8: `state: 'signed-in', error: 'Google token refresh failed (400): Token has been expired or revoked.'` The response text is Google's usual one from my own knowledge, not captured live.
- **Fix:** Check `error.code === 'invalid_grant'` in both files; `GoogleOAuthError` already carries it.

## Low

**F9. A workspace deletion interrupted halfway leaves note files on Drive for good.**

- **Where:** `core/components/gdrive-auto-sync/pull-workspaces.ts:151`. The folder is marked deleted before it is emptied, so the listing that follows a failure reports it as deleted and drops the pending entry.
- **Trigger:** Any error while the files are being removed.
- **User sees:** Nothing. "Deleted" notes stay in Drive and use space.
- **Evidence:** REPRODUCED for the Drive functions, with the hook's steps copied into the spec, F9: `{ keptAfterFailure: true, pendingAfterListing: [], noteFilesLeft: 3 }`.
- **Fix:** Clear the pending entry only after `deleteDriveWorkspace` succeeds (`:78`), not at `:151`.

**F10. Two installs with the same device id do not see each other's edits live.**

- **Where:** `nbstore/impls/gdrive/space-listing.ts:138` skips files carrying this device's id. Android keeps that id in localStorage (`packages/frontend/apps/android/src/gdrive/config.ts:24-34`) and `AndroidManifest.xml:12` sets `allowBackup="true"` with no exclusion rules.
- **Trigger:** A phone restored or transferred from another while both stay in use, or a copied desktop profile.
- **User sees:** Edits from the other device do not appear while the workspace stays open. Reopening should fetch them (TRACED).
- **Evidence:** REPRODUCED with two clients sharing an id, F10: `updates delivered after 12 polls: 0`. I did not verify that Android really restores this localStorage.
- **Fix:** Exclude the id from backup and transfer, or store it in Android's no-backup folder.

**F11. If a token refresh never answers, syncing stops without an error.**

- **Where:** `nbstore/impls/gdrive/drive-request.ts:86` awaits the token outside the 45 s limit. The desktop refresh passes no timeout (`packages/frontend/apps/electron/src/main/gdrive/oauth.ts:62-65`).
- **Trigger:** A token refresh that hangs on a dead connection. Android is less exposed: its native requests have 10 s and 15 s limits.
- **User sees:** Status still says connected, with no error and no updates.
- **Evidence:** REPRODUCED with an injected promise that never settles: `F11 {"status":"connected","pollError":null,"requestsIn10Min":0}`. I did not show that Electron's network stack really hangs this long.
- **Fix:** Put a timeout on the token request.

## Dropped, or too weak to count

- **"Storage full" stays on after space is freed, until a new attachment uploads or the app restarts:** TRACED only (`nbstore/sync/blob/peer.ts:267`), and it is unmodified AFFiNE code.
- **A new note is uploaded twice on its first sync:** Seen once in the F1 run (two `note` files). Harmless, and I did not check whether AFFiNE does the same.
- **My earlier idea that F6 depends on doc id order:** The control disproved it.
- **Theories a guard or later poll already covers:** Compaction overwriting another device's snapshot, a late connection attempt killing the poll timer, and edits lost when a full listing overlaps an upload.

## Checked and found sound (code reading, plus existing specs where they exist)

- Compaction: per-device snapshots, the 10-minute grace period, re-listing when files vanish mid-read, and refusal to compact incomplete docs.
- Polling: backoff, recovery when the network returns, and the hidden-window interval (22 December finding 8's fix).
- The fixes for 22 December findings 6 and 7 inside `blob.ts` and `space-listing.ts`, apart from the missing caller in F3.
- Doc deletion markers, including offline deletes and two devices deleting at once.
- Server-time checkpoints when device clocks are wrong.
- Merging of duplicate folders, except for a very small window where a file could be added just before an emptied duplicate is deleted.
- Retries for 401, 429 and 5xx.

## Not reached

- Real Drive behaviour: page times, listing delays, and whether metadata-only changes update `modifiedTime`.
- Several desktop tabs writing the Drive settings map at the same moment.
- Android background suspension and a real backup restore.
- Todos sync (`atlas-shared`, `tessera-module`), which was outside my area.
- The React hooks in `gdrive-auto-sync` were read but not run.
