# Removed from upstream AFFiNE (Atlas fork)

Owner decision 2026-12-17: AFFiNE login, cloud, AI, telemetry, error reporting, billing and
the server are **removed**, not hidden. This file lists every removal.

Owner decision 2026-12-29: Atlas Wiki is its own app. It never takes a version of AFFiNE again,
and the running app asks no AFFiNE server for anything. The code that came from AFFiNE stays and
belongs to Atlas Wiki; the licenses and the credits stay too.

One commit per removed area. Each section: what, where, how, and what stays as a stub.

## 1. Telemetry + error reporting (Sentry)

**Why stubs instead of deleting call sites:** `@affine/track` is imported by ~167 files.
Rewriting every call site would make each upstream merge conflict. Instead the package keeps
its public API and every function is a no-op. No telemetry code, SDK or endpoint is shipped.

| Path                                                                                                      | Change                                                                                                                |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `packages/frontend/track/src/tracker.ts`                                                                  | Replaced by a no-op object with the same methods (`track`, `track_pageview`, `identify`, `people.set`, `opt_*`, ...). |
| `packages/frontend/track/src/telemetry.ts`                                                                | Replaced by no-op functions and loose types (`setTelemetryTransport`, `setTelemetryContext`, `flushTelemetry`, ...).  |
| `packages/frontend/track/src/sentry.ts`                                                                   | Replaced by `{ init, enable, disable }` no-ops.                                                                       |
| `packages/frontend/track/src/state.ts`                                                                    | Deleted (session/client ids, only used by the real tracker).                                                          |
| `packages/frontend/track/src/__tests__/tracker.spec.ts`                                                   | Deleted (tested the removed tracker).                                                                                 |
| `packages/frontend/track/package.json`                                                                    | Dropped `@sentry/react`, `nanoid`, `react-router-dom`.                                                                |
| `packages/frontend/core/src/components/affine/affine-error-boundary/index.tsx`                            | Sentry `ErrorBoundary` -> `react-error-boundary` (already a dependency).                                              |
| `packages/frontend/core/src/{desktop,mobile}/router.tsx`                                                  | Sentry router wrapper removed; plain `createBrowserRouter`.                                                           |
| `packages/frontend/core/src/modules/workspace-indexer-embedding/entities/embedding-{enabled,progress}.ts` | Sentry `logger` -> `console` (module goes away with AI removal).                                                      |
| `packages/frontend/apps/electron/src/main/index.ts`                                                       | `Sentry.init` block and imports removed.                                                                              |
| `packages/frontend/apps/electron/src/preload/bootstrap.ts`                                                | `@sentry/electron/preload` import removed.                                                                            |
| `packages/frontend/apps/electron/scripts/common.ts`                                                       | Sentry esbuild plugin and `SENTRY_*` defines removed.                                                                 |
| `tools/cli/src/rspack/index.ts`                                                                           | Sentry webpack plugin removed.                                                                                        |
| `packages/frontend/core/package.json`, `apps/electron/package.json`, `tools/cli/package.json`             | `@sentry/*` dependencies dropped.                                                                                     |

Still present, removed later with the server/admin: `packages/frontend/admin` (`@sentry/react`).
The telemetry setting toggle in Settings still exists but does nothing; it goes with the
settings clean-up.

## 2. AFFiNE AI

Deleted outright (folders): `packages/frontend/core/src/blocksuite/ai`, `blocksuite/view-extensions/ai`,
`blocksuite/store-extensions/ai`, `modules/ai-button`, `modules/workspace-indexer-embedding`,
`__tests__/ai`, `desktop/pages/workspace/chat`, `desktop/pages/workspace/detail-page/tabs/chat.tsx`,
`desktop/components/ai-island`, `modules/peek-view/view/ai-chat-block-peek-view`,
`components/hooks/affine/use-ai-chat-config.ts`, `apps/android/src/plugins/ai-button`.

Kept (moved out of the AI folder, no AI calls):

- `blocksuite/utils/mindmap.ts` (`isMindMapRoot`, `isMindmapChild`; used by copy-as-image).
- `blocksuite/text-renderer/` (markdown renderer used by the backlinks panel).
- `blocksuite/blocks/transcription-block/{model,view}.ts` + `store-extensions/transcription`
  so existing audio notes still load. The audio transcription job still exists but only
  talks to the AFFiNE server; it goes with section 3.

Edited call sites: `modules/index.ts` (AI module registration), `blocksuite/manager/{store,view}.ts`
(`.ai()` kept as a no-op so callers compile), `block-suite-editor/{index,starter-bar}.tsx`,
`desktop/workbench-router.ts` (`/chat` route), `detail-page.tsx` (chat sidebar tab),
`peek-view` (AI chat block peek), `workspace/global-schema.ts` (AI chat block schema),
workspace settings (Embedding tab), mobile detail page and Android app (AI button),
`root-app-sidebar` (Intelligence link), `workspace-side-effects.tsx` (AI provider + events).

Not done yet: Android native `AIButtonPlugin.kt` (Android phase); AI i18n strings; the
`enable_ai*` feature flags (harmless, nothing reads them for UI now except paragraph hint).

## 3. Sign-in, AFFiNE Cloud, sharing, publish (stage 1: UI and network)

The app makes no request to an AFFiNE server. It reads the pages behind link cards and pasted
pictures itself (`core/src/utils/web-reader.ts`), and the HTML preview and the export as PDF use
what is in the app. So a PDF has no font for Chinese, Japanese and Korean text.

- Atlas omits `packages/common/native` and the desktop and Android Hashcash
  bindings for AFFiNE sign-in. Google Drive uses its own OAuth flow. The desktop
  storage bridge converts storage errors directly through N-API.
- `modules/cloud/services/fetch.ts`: `FetchService.fetch` throws at once (`ATLAS_NO_SERVER`).
  GraphQL, auth session, realtime and every cloud store go through it.
- `modules/cloud/stores/server-config.ts`: `fetchServerConfig` throws at once (it used
  `globalThis.fetch` directly).

Removed UI:

- Sidebar: user avatar / sign-in, "Download App" (web), cloud and sync status in the
  workspace switcher.
- Workspace switcher: AFFiNE Cloud and self-hosted server sections, "Sign in to AFFiNE",
  "Add server" (`add-server/` deleted). Local workspaces only.
- Create workspace: "Workspace type" selector removed (`server-selector*` deleted); always local.
- Doc header: Share button (desktop), share button (mobile, file deleted), share submenu and
  page history in the doc menu (`history-tips-modal/` deleted).
- "Enable AFFiNE Sync" banner on web (`top-tip.tsx`) and panels in workspace Preference and
  Storage (`preference/enable-cloud.tsx`, `preference/sharing.tsx`, `preference/ai.tsx` deleted).
- Settings: account panel and sign-in button (`account-setting/` deleted); Plans, Billing,
  Notifications (`general-setting/{plans,billing,notifications}` deleted); workspace Members,
  Billing, License, Integrations (calendar, Readwise, MCP) and BYOK
  (`workspace-setting/{members,billing,license,integration,byok}` deleted).
- Routes and pages deleted: `/auth/*`, `/sign-in`, `/signIn`, `/magic-link`, `/oauth/*`,
  `/desktop-signin`, `/open-app/*`, `/invite/*`, `/expired`, `/subscribe`, `/upgrade-to-team`,
  `/upgrade-success*`, `/ai-upgrade-success`, `/try-cloud` (desktop and mobile routers).
- 404 page: no signed-in user, no sign-in form.

Stage 2 (not done yet): the `modules/cloud` internals (AuthService, ServersService, cloud
workspace flavour, `nbstore/impls/cloud`) are now dead code. The dialogs went on 30 December. They are deleted together with the workspace-engine
rewrite for Google Drive sync (Phase 2), so local workspaces never break in between.

## 4. Billing, Pro upsells, quotas, licenses

Nothing can be bought, so every plan, quota and upgrade path is deleted. All paths below are
under `packages/frontend/core/src/` unless they say otherwise.

| Path                                                                                                                                                                                                                                                                                                                                                               | Change                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modules/paywall/`, `modules/quota/`                                                                                                                                                                                                                                                                                                                               | Deleted (native paywall provider, workspace storage/member quota, `QuotaCheck` "sync paused" modal). Registration removed from `modules/index.ts`.          |
| `modules/cloud/{entities,services,stores}/` subscription, subscription-prices, invoices, workspace-invoices, workspace-subscription, user-quota, user-copilot-quota, selfhost-license, selfhost-generate-license                                                                                                                                                   | Deleted with their specs; exports and registrations removed from `modules/cloud/index.ts`.                                                                  |
| `components/over-capacity/`                                                                                                                                                                                                                                                                                                                                        | Deleted (storage-limit toast); removed from `providers/workspace-side-effects.tsx`.                                                                         |
| `components/affine/page-history-modal/`, `components/atoms/page-history.ts`                                                                                                                                                                                                                                                                                        | Deleted. Page history is a cloud feature (GraphQL `listHistory`) with a Pro prompt. Its command palette entry and the modal in `detail-page.tsx` are gone.  |
| `desktop/pages/workspace/detail-page/tabs/analytics*`                                                                                                                                                                                                                                                                                                              | Deleted (cloud-only view analytics with a Team-plan paywall); `enable_view_analytics_panel` flag removed.                                                   |
| `components/affine/auth/user-plan-button.tsx`, `auth/style.css.ts`, `components/affine/subscription-landing/`, `hooks/affine/use-ai-subscribe.ts`, `hooks/affine/use-subscription-notify.tsx`, `root-app-sidebar/user-info/`, `workspace-selector/user-with-workspace-list/user-account/`, `desktop/dialogs/setting/workspace-setting/storage/workspace-quota.tsx` | Deleted. They were unreachable after section 3.                                                                                                             |
| `modules/share-menu/`                                                                                                                                                                                                                                                                                                                                              | Deleted (whole module was unreachable after section 3; it held the plan tag).                                                                               |
| `mobile/dialogs/setting/{subscription,user-usage,user-profile}`, `mobile/components/user-plan-tag`                                                                                                                                                                                                                                                                 | Deleted. Mobile Settings no longer shows plans, usage, or the account/sign-in row.                                                                          |
| `modules/dialogs/constant.ts`                                                                                                                                                                                                                                                                                                                                      | `plans`, `billing`, `workspace:billing`, `workspace:license` setting tabs removed; the self-hosted redirect in `desktop/dialogs/setting/index.tsx` removed. |
| `blocksuite/view-extensions/editor-view/file-size-limit.ts`                                                                                                                                                                                                                                                                                                        | Over-size file shows an error toast instead of opening Plans.                                                                                               |
| `blocksuite/database-block/properties/file/view.tsx`                                                                                                                                                                                                                                                                                                               | "Upgrade to Pro" link removed.                                                                                                                              |
| `components/cloud/share-header-right-item/user-avatar.tsx`                                                                                                                                                                                                                                                                                                         | Plan badge removed.                                                                                                                                         |
| `apps/ios/src/`                                                                                                                                                                                                                                                                                                                                                    | `native-purchase-bridge*`, `plugins/paywall` deleted; App Store purchase, Stripe checkout and subscription-state hooks removed from `app.tsx`.              |
| `apps/electron-renderer/src/app/app.tsx`                                                                                                                                                                                                                                                                                                                           | `/upgrade-success` paths dropped from the dev whitelist.                                                                                                    |

Not done: iOS native Swift paywall (`apps/ios/App/App/Onboarding/AppPaywall*`, `Plugins/PayWall`,
`Packages/AffinePaywall`, `Products.storekit`) stays until an iOS phase, because removing it needs
Xcode project edits; nothing in the JS app calls it now. `@affine/track` paywall events are
no-ops. `com.affine.payment.*` i18n strings are left (unused).

## 5. Server, admin panel, server tooling

Atlas never runs or talks to an AFFiNE server, so the server and everything that only exists for
it is deleted.

| Path                                                                                                             | Change                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/backend/server`, `packages/backend/native` (`@affine/server`, `@affine/server-native`)                 | Deleted. Removed from `Cargo.toml` members; `Cargo.lock` pruned.                                                                                    |
| `packages/backend/server/src/schema.gql`                                                                         | Moved to `packages/common/graphql/schema.gql`; `codegen.yml` points there. `@affine/graphql` stays until the cloud module goes (section 3 stage 2). |
| `packages/frontend/admin` (`@affine/admin`)                                                                      | Deleted.                                                                                                                                            |
| `tools/revert-update` (server Yjs tool), `tools/copilot-result` (AI test Slack report)                           | Deleted.                                                                                                                                            |
| `tests/affine-cloud`, `tests/affine-cloud-copilot`, `tests/affine-desktop-cloud`, `tests/kit/src/utils/cloud.ts` | Deleted (they start the server).                                                                                                                    |
| `.docker/` (server dev compose, self-host), `.render/`, `render.yaml`                                            | Deleted.                                                                                                                                            |
| `.github/workflows/{build-images,copilot-test,copilot-test-automatically}.yml`                                   | Deleted (server images and AI tests). `build-test.yml` and `release.yml` still have server jobs; the fork has no CI of its own yet.                 |
| `tools/cli/src/{dev,bundle,bundle-shared,run}.ts`, `tools/utils/src/distribution.ts`                             | `@affine/server` and `@affine/admin` targets and aliases removed. `BUILD_CONFIG.isAdmin` and the `admin` distribution type stay (always false).     |
| `packages/frontend/i18n/build.ts`                                                                                | No longer reads the server's `USER_FRIENDLY_ERRORS`; the `error.*` strings already in `en.json` are kept.                                           |
| `.oxlintrc.json`, `.vscode/launch.template.json`                                                                 | Server/admin entries removed.                                                                                                                       |
| `tsconfig.json`, `tools/utils/src/workspace.gen.ts`, `yarn.lock`                                                 | Regenerated (`yarn affine init`, `yarn install --mode=update-lockfile`).                                                                            |

Not done: **hashcash** stays. `packages/common/native` (`affine_common`) is also used by
`frontend/native` (napi helpers, nbstore) and `mobile-native`, and hashcash is the sign-in
captcha: electron `ui/challenge.ts` + `auth/handlers.ts`, Android/iOS `HashCash` plugins and the
uniffi `hashcashMint` binding. It goes with the sign-in internals in section 3 stage 2, when the
Android/iOS uniffi bindings are regenerated anyway. `.devcontainer/` still starts Postgres/Redis.

## 6. Auto-update

The app looks for no new versions at all and cannot change its own version, up or down (owner
decision 2026-12-30). A new version is [installed as a package](INSTALLING.md). Atlas Wiki had an
updater and a "Go back" of its own for some days (`core/src/modules/atlas-update`,
`electron/src/main/atlas-update*.ts`, `AtlasUpdatePlugin.kt`, the signed `latest.json`): removed too.

| Path                                                                  | Change                                                                                             |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `packages/frontend/apps/electron/src/main/updater/`                   | Deleted (electron-updater, AFFiNE update provider, Windows updater, update events).                |
| `apps/electron/src/main/{index,events,handlers}.ts`                   | `registerUpdater`, `updater` events and handlers removed.                                          |
| `apps/electron/src/main/application-menu/create.ts`                   | Help menu: "Check for Updates", and the affine.pro "Learn More" and "Documentation" links removed. |
| `apps/electron/resources/app-update.yml`                              | Deleted; dropped from `forge.config.mjs` `extraResource` and from `scripts/generate-assets.ts`.    |
| `apps/electron/package.json`                                          | `electron-updater` dependency and the `./main/updater/event` export removed.                       |
| `apps/electron/scripts/common.ts`                                     | `electron-updater` no longer an esbuild external.                                                  |
| `packages/frontend/electron-api/src/index.ts`                         | `UpdateMeta` type export removed.                                                                  |
| `apps/electron/test/main/updater.spec.ts`, `test/main/mocks/`         | Deleted (tested the removed updater). `handlers.spec.ts` no longer mocks it.                       |
| `core/src/desktop/dialogs/setting/general-setting/about/style.css.ts` | Unused check-update styles removed.                                                                |

## 7. AFFiNE branding (Atlas Wiki)

AFFiNE's name and logo belong to its owners, so the fork is rebranded. Up to version 1.0.2 it
was called Tessera Atlas. [INSTALLING.md](INSTALLING.md) lists what keeps its old name and why.

- Name "Atlas Wiki": all locales (values only) and every visible text in the code.
- Icons: the Atlas icon replaces every Electron icon (`resources/icons/*.png|ico|icns`, tray),
  the web favicon, the Android launcher and store icon, the pictures of the macOS and Windows
  installers and the logo on the "not found" page.
- Electron: `productName` AtlasWiki, app ids `app.atlas.wiki[.channel]`, URL scheme
  `atlas-wiki://`, Linux package `atlas-wiki`, Squirrel icon from the local `.ico` (no AFFiNE CDN).
- Removed links to affine.pro: sidebar "Learn more", About contact/community/legal links,
  settings footer ("Star us on GitHub" modal and feedback line), "Invite members" sidebar item,
  the header of the "not found" page (AFFiNE logo, website, blog, contact, download), the template
  article. "What's new" and every feedback link open the Atlas release repository.
  About keeps one attribution link to the upstream repo, as the MIT license asks.
- Removed files: the two stickers with AFFiNE's logo, `imgs/affine-text-logo.png`,
  `affine.metainfo.xml` (replaced by `atlas-wiki.metainfo.xml`), the `affine://authentication`
  link of the Android app (cloud sign-in is gone, section 3).
- The About page telemetry switch is removed (telemetry itself was removed in section 1).

## 8. iOS app

Owner decision 2026-12-17: targets are Android and Linux (deb, rpm, source package); Windows
only where config already exists. iOS cannot be built or tested here, so
`packages/frontend/apps/ios` (`@affine/ios`, incl. the native Swift paywall and Hashcash plugin)
is deleted. CLI dev/bundle targets and aliases for it are removed; `tsconfig.json`,
`workspace.gen.ts` and `yarn.lock` regenerated. `BUILD_CONFIG.isIOS` branches in shared code stay
(always false). `.github/workflows/{build-test,release-mobile}.yml` still name iOS jobs.

## 9. Unused media

About 22 MB of videos and pictures in `packages/frontend/core/public` that no code, template or
page shows: the AI and "Star us" videos, eight pictures of an old welcome page, and the screenshots
that only a web app store reads. `static/newIssue.mp4` and `static/templates` are used and stay.

## 10. What was left of AFFiNE's project (2026-12-30)

| Path                                                                                                                                    | Change                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.github/`                                                                                                                              | AFFiNE's release, labeler and title workflows, its actions, CLA, code owners and sponsor button deleted. Its daily release workflow still ran here. `atlas-test.yml` stays.                                        |
| `docs/`                                                                                                                                 | AFFiNE's building, server, triage and contribution pages deleted; [CONTRIBUTING.md](../CONTRIBUTING.md) is new.                                                                                                    |
| `docs/reference`, `tools/{changelog,commitlint,doc-diff,playstore-auto-bump}`, `.devcontainer`, `.codesandbox`                          | Deleted, nothing used them.                                                                                                                                                                                        |
| `core/src/components/affine/onboarding`, the `/onboarding` page and window, `app-config-storage`                                        | Deleted. The tour never opened any more and showed the AFFiNE logo.                                                                                                                                                |
| `core/src/components/pure/help-island`, the command "What's new"                                                                        | Deleted, they opened AFFiNE's pages or a page that does not exist.                                                                                                                                                 |
| `apps/android`: `ai/`, `components/`, `theme/`, `service/{GraphQL,SSE,Web}Service.kt`, `AIButtonPlugin.kt`, the Gradle module `service` | Deleted, the AI chat had no button any more. Compose, Hilt, Apollo and KSP went with it.                                                                                                                           |
| `i18n`                                                                                                                                  | 1174 texts that no code names (cloud, payment, AI, updates) deleted by `yarn workspace @affine/i18n build --cleanup`. It used to delete plurals and texts with a changing name that are in use; now it keeps them. |

- 30 December 2026: AFFiNE's own phone interface (`core/src/mobile`, `apps/mobile`, its end-to-end tests), which
  the Android app never used, and the windows for an AFFiNE account and shared pages: sign in, change
  password, verify email, enable cloud, deleted account, share page, notifications. 328 source files that no app
  loads any more, found by following every import from the starting points of the desktop, Android and web build.
- 30 December 2026: the last login pages (`component/auth-components`), the page for AFFiNE's web clipper
  (`/clipper/import`, `modules/import-clipper`), the "Local" mark of a workspace, and the list filters "Shared"
  and "Integration". No workspace of Atlas Wiki has members, a server or an integration.
