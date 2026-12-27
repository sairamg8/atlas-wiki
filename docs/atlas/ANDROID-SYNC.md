# Android and Drive sync checks

Run `tools/atlas/upstream-sync.sh check` with Node 22 to check the working tree.
The same tests run when the [upstream pipeline](UPSTREAM-SYNC.md) evaluates a
candidate. Test logs are in `.atlas-sync/`. The tests use simulated storage and
Drive responses and require no Google sign-in.

## What to check when sync appears stuck

| Symptom                                         | What happens in Atlas                                                                                                                                                                                                                                                 | Regression coverage                                                     |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Google sign-in reports a lookup failure         | Android retries failed DNS lookups with bounded delays. A POST that times out after transmission is never replayed by this retry logic. Persistent lookup failures still require a working resolver.                                                                  | `native-fetch.spec.ts`                                                  |
| A desktop document has a title but no content   | The workspace index and document body sync separately. If the root is still missing after four seconds, Atlas replays local data and checks the selected document against Drive using its Yjs state vector even when timestamps agree. Retry sync repeats this check. | `gdrive.spec.ts` covers incomplete local data and matching checkpoints. |
| Desktop changes are slow to appear              | Android forwards visibility to the sync worker. Returning to the app triggers a poll. At most four changed files are delivered concurrently during a poll.                                                                                                            | `gdrive.spec.ts`                                                        |
| A task opens with old data                      | One foreground timer checks metadata every five seconds with Todos open or a task active and every fifteen seconds otherwise. Network latency and retry delays add to those intervals.                                                                                | `useDriveSyncEffects.spec.ts` and the Todos module tests                |
| Sync reports completion early or keeps spinning | Background workspaces wait for attachment downloads before disposal. The last idle or error event is delivered even when several events fall within one second.                                                                                                       | `activity.spec.tsx` and `sync.spec.ts`                                  |

## Cross-device regression cases

The pipeline also checks these cases without changing any real Drive files.

- `gdrive.spec.ts` simulates a failed download followed by a newer edit. On reopen, Atlas must recover both edits. It also checks late uploads from a slower device, a rewritten snapshot with an unchanged timestamp, and concurrent offline deletions with or without an existing snapshots folder.
- `driveSync.test.ts` checks that two devices creating their first Todos file converge on the same file. It covers a task edit with an unchanged task count, a stale local copy beside a newer sync checkpoint, and refusal to overwrite malformed or unsupported Drive data.
- `crossDeviceSync.test.ts` swaps the order of desktop and phone changes to check simultaneous edits, deletions and focus timers. A delayed stop must leave a newer session on the same task running.

## Device checks before distribution

Use a test account and a fresh Android profile. Preserve any existing profile with unsynced edits.

1. Check the welcome page, sign-in, and workspace creation in portrait and landscape, with the keyboard open. The status bar and gesture bar should stay clear of the controls.
2. Sign in with the same account as desktop. Open a desktop-created document and verify its body and an attachment. Tap Todos in the sidebar and open a task with one more tap.
3. Edit the task on desktop while Todos is visible. Repeat with the phone in the background, then resume. Check that both edits arrive and the app reports completion.
4. Make separate offline edits on both devices, reconnect, and verify both changes or resolve the displayed conflict. Check that deleted documents stay deleted.
5. With connectivity interrupted during the first download, restore connectivity and use Retry sync if offered. The same document should open without restarting Atlas.
