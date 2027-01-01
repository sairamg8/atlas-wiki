# Contributing to Atlas Wiki

Atlas Wiki is an offline-first app for Linux, Windows and Android. You can work on
it without a Google account. Start with a small reproducible problem or a focused proposal.

## Report a problem

Search [existing issues](https://github.com/sairamg8/atlas-wiki/issues) and
[known issues](docs/atlas/KNOWN-BUGS.md). Include your Atlas version, platform,
steps, expected result and actual result. For sync issues, describe the order of
edits on each device and when each was online. Use invented data.

Remove names, email addresses, document IDs, Drive links and credentials from
logs and screenshots. Never upload a profile or workspace backup. Follow
[SECURITY.md](SECURITY.md) for security problems.

## Make a change

1. Fork the repository, clone your fork and create a topic branch from current
   `main`. Discuss data migrations and larger features in an issue first.
2. Follow [local setup](docs/atlas/CONFIGURATION.md). Use the Node version in
   `.nvmrc`, the pinned Yarn version and an isolated browser profile.
3. Reproduce the problem, add a regression test where feasible, then make the
   smallest change that fixes it. Keep unrelated formatting out of the diff.
4. Use the checks below. For visual changes include before and after screenshots
   at the affected window sizes. For storage changes test reopening old data
   on copies and describe how recovery works.
5. Open a pull request against `sairamg8/atlas-wiki:main`. Link the issue,
   explain the behavior change and list checks run, failures and skipped checks.
   Keep private settings, signing material and generated packages out of Git.

## Owner review

Every PR to `main` from another author needs approval from @sairamg8 on the
latest commit. New commits require fresh approval. A dismissed approval or
request for changes blocks merging. Owner-authored PRs still require all 19
tests. The status refreshes when Atlas tests finish or a review changes.
If an event is delayed, maintainers can run **Atlas owner approval**
on `main` to refresh the status from GitHub.

## Choose checks

From the repository root, use `tools/atlas/all-tests.sh` with a group name.

| Change | Relevant groups or checks |
| --- | --- |
| Documentation | Check links, examples and `git diff --check` |
| Editor or canvas | `editor`, `browser` |
| Todos, habits or reminders | `todos`, `unit`, `desktop` |
| Storage or sync | `unit`, `desktop`, [two-device checks](docs/atlas/ANDROID-SYNC.md) |
| Shared code | `types`, `lint` and the affected groups above |

The default script excludes browser tests. See [the workflow](.github/workflows/atlas-test.yml)
for prerequisites and Android checks. Every pull request targeting
`main` must pass all 19 checks, including the ten browser sweeps
and the Windows installer. This includes
forks and documentation changes. GitHub may ask a maintainer to approve a
first-time contributor's run. For a merge commit with the identical tested Git tree,
`main` verifies the 19 PR results instead of repeating the suite. Otherwise
the full suite runs again. Resolve review discussions before merging.

## Upstream changes

Read [Checking AFFiNE updates](docs/atlas/AFFINE-UPDATES.md) before proposing
an upstream port. Include the original commit, preserve license notices and
explain how the change affects offline use, existing data and Atlas features.
See [NOTICE](NOTICE) and [LICENSE](LICENSE).
