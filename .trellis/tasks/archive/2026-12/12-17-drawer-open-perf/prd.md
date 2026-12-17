# Speed up drawer opening and remove the black loading wait

## Goal

Clicking a topic in a Linux.do topic-list page should show readable content in the drawer quickly and never leave the user staring at an empty, near-black panel while the page loads. Existing drawer behavior (hidden Linux.do chrome, tracking fallback, history, Escape, new-tab, scroll lock, sandbox) must stay intact.

## Confirmed Facts

- Topic-list clicks are intercepted in capture phase: `handleDocumentClick` calls `preventDefault()` / `stopPropagation()` and opens `IframeDrawer` instead of letting Discourse perform its own client-side SPA navigation (`src/contentScripts/views/App.vue:508-531`).
- Every open mounts a fresh `IframeDrawer` with a new `<iframe :src="props.url">`; every close destroys it (`about:blank` + node removal, `src/components/IframeDrawer.vue:109-122`). Each open is therefore a cold full-document load (HTML + Discourse bundle boot + topic data).
- The iframe is hidden with `v-show="showIframe"` and `showIframe` only becomes `true` inside the iframe `load` handler (`IframeDrawer.vue:44,102-107,186-199`). `load` waits for every subresource (images/avatars/etc.), and the hidden iframe cannot paint progressively. The drawer content area shows only its dark surface (`--bew-bg: hsl(230deg 12% 4%)` in dark mode, `App.vue:869-880`) over the black backdrop, matching the reported all-black screenshot.
- `applyLinuxDoDrawerChrome` (hides `.d-header`, `.sidebar-wrapper`, collapses the sidebar column) and `topicVisitTracker.onLoad` also only run on the iframe `load` event (`IframeDrawer.vue:102-107`).
- Discourse serves an app shell and boots its Ember client; a normal in-site click is a client-side SPA transition, while the drawer forces a fresh document boot. Some gap between drawer first open and native SPA navigation will remain even after removing the `load` gate.
- Current spec/tests encode the load-time contracts: drawer chrome injection in `handleIframeLoad`, iframe resources released on close/unmount, `#bewly-wrapper` mounted only while `showIframeDrawer` is true, exact sandbox string, and topic-tracking behavior (`.trellis/spec/frontend/component-guidelines.md`, `src/tests/linuxDoMigration.spec.ts:1928-1973`, `src/tests/linuxDoDrawerTracking.spec.ts`).

## Requirements

| ID | Requirement | Acceptance |
|---|---|---|
| R1 | Remove the black dead wait: as soon as the drawer opens, the content area shows an immediate loading indicator (centered spinner + short localized label on the drawer surface) instead of an empty dark panel; header buttons (`Close / Esc`, `Open in new tab`) remain visible and usable. | AC1, AC3 |
| R2 | Do not gate iframe visibility on the full `load` event. Reveal the iframe as early as safely possible so the page renders progressively; drawer chrome hiding must be in effect before/at reveal so Linux.do's full header/sidebar do not linger visibly. Remove the indicator once content is presented. | AC2, AC4 |
| R3 | Preserve all existing drawer contracts: hidden chrome, canonical `/1` URL, host-owned history (push/pop/close restoration), Escape handling in host and iframe, new-tab action, scroll lock, exact sandbox tokens, and resource cleanup on close/unmount. | AC5 |
| R4 | Preserve the topic-view tracking contract: at most one tracking request per eligible rendered topic document; no tracking request triggered by placeholder/loading state or by early reveal before real topic content exists; close/teardown still aborts work. | AC6 |
| R5 | Validate with automated tests (including a regression that fails on today's `load`-gated reveal), typecheck, lint, coverage, production build, and a real-browser timing check when feasible. | AC7 |

## Acceptance Criteria

- [x] AC1 / R1: Within the same interaction turn as opening the drawer, the content area displays the loading indicator (spinner + localized label) until real content is painted; header controls remain on top and clickable; indicator disappears after reveal. (Automated: `iframeDrawerReveal.spec.ts` asserts immediate indicator, localized labels for all 4 locales, and that the indicator stays after iframe reveal until `#topic-title` + `.topic-body .cooked` content renders or `load`/`complete` fires.)
- [x] AC2 / R2: With a deliberately delayed subresource (e.g. a slow image), content is revealed before the iframe `load` event completes (verified by a test that holds `load` pending while the document is ready). (Automated: tests stub `contentDocument.readyState = 'interactive'` or loading+content and never dispatch `load`; iframe reveals and loading clears when topic content exists.)
- [x] AC3 / R1: Closing via button, backdrop, or Esc during loading cleanly cancels the load and releases iframe resources; no stale callbacks after teardown. (Automated: close button and Escape during `loading` remove the iframe/indicator and leave 0 timers; backdrop shares `handleClose`.)
- [x] AC4 / R2: At reveal, `.d-header` and `.sidebar-wrapper` inside the iframe are hidden and the layout is collapsed; no persistent flash of Linux.do's full site chrome. (Automated: chrome style is present in the document before `showIframe` is set; existing `applyLinuxDoDrawerChrome` CSS tests pass.)
- [x] AC5 / R3: Existing suites (`linuxDoMigration.spec.ts`, `linuxDoDrawerTracking.spec.ts`, `linuxDoTopicTracking.spec.ts`) pass, with only intentional source-contract assertions updated in lockstep; spec docs updated to the new reveal contract. (Automated: all 14 test files / 342 tests pass.)
- [x] AC6 / R4: Eligible topic still yields exactly one tracking request once native topic content is rendered; ineligible/empty/loading documents yield none; timeout/close cleanup behavior unchanged. (Automated: existing tracking suites pass; early reveal alone sends no `fetch`.)
- [x] AC7 / R5: Recorded before/after timing from click to first visible content in a real browser (or documented blocker if live validation is not possible); changed-scope coverage >= 80%; `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` results recorded honestly. (See Validation Record; live browser timing is NOT RUN.)

## Out of Scope

- Preloading/warming the target page on hover or pointer-down, persistent iframe reuse, or in-frame SPA routing (explicitly deferred by the chosen low-risk scope).
- Replacing the iframe drawer with a native Vue reader or changing the sandbox model.
- Restoring clipboard/copy-link behavior or moving history ownership out of `App.vue`.
- Background/network proxying, credentials, or server-side Discourse changes.

## Resolved Decisions

- Scope: low-risk optimization only — early reveal instead of waiting for `load`, a loading indicator while waiting, and early chrome-hiding style injection. Keep the existing "closing destroys and releases the iframe" lifecycle contract.
- Loading visual: dark drawer surface + centered spinner + short localized label, following the same locale set already used by drawer buttons (`en`, `cmn-CN`, `cmn-TW`, `jyut`).
- The loading gap is expected to shrink to a short progressive load; a cold full-document iframe load may still be slower than Discourse's native SPA navigation, which is accepted for this scope.

## Risks / Notes

- Revealing the iframe before Discourse's own CSS/DOM is ready may briefly show unstyled content or Linux.do's header/sidebar unless the chrome-hiding style is injected at the earliest same-origin opportunity (not only on `load`).
- Early reveal changes the moment the topic tracker should start observing; it must still wait for actual topic content and stay single-shot.
- The loading indicator must disappear reliably in every outcome (successful reveal, load error, close during loading) without flashing or lingering over content.

## Validation Record

- Worktree/branch: `/home/decade/BewlyLinuxDo-worktrees/fix-drawer-open-perf` on `fix/drawer-open-perf` (based on `main` at `35cc0961`).
- `pnpm exec vitest run src/tests/iframeDrawerReveal.spec.ts` — PASS (11 tests). Also ran `linuxDoDrawerTracking.spec.ts`, `linuxDoMigration.spec.ts`, `linuxDoTopicTracking.spec.ts` — PASS (179 tests total including new spec).
- `pnpm exec vitest run` — PASS, 14 files / 342 tests.
- Coverage (`vitest run --coverage --coverage.provider=v8 --coverage.include='**/IframeDrawer.vue'` with `iframeDrawerReveal.spec.ts` + `linuxDoDrawerTracking.spec.ts`) — `IframeDrawer.vue`: 98.82% statements, 98.14% branches, 92.85% functions, 98.82% lines.
- Follow-up after first manual check: loading indicator was cleared at iframe `interactive` before Discourse rendered the topic, so it could be missed; changed to stay visible until topic content markers (`#topic-title` + `.topic-body .cooked`) exist, with `load`/`readyState === 'complete'` as fallback, and rebuilt the worktree extension (bundle contains the loading label and `.iframe-drawer-loading` CSS).
- `pnpm typecheck` — PASS (exit 0).
- `pnpm build` — PASS (web, prepare, js, background builds completed).
- `pnpm exec eslint` on touched source/spec/task files — PASS after fixing trailing newline in `task.json`.
- `pnpm lint` (whole repo) — FAIL, 20 pre-existing errors in unrelated `.trellis/tasks/archive`, `.trellis/workspace` files; none in changed files.
- Real-browser timing/visual check — PASS by user manual verification after syncing the rebuilt `extension/` into the loaded main checkout path and reloading: drawer opens faster and the loading indicator appears; user confirmed no remaining issue.
- Commit — made on `fix/drawer-open-perf` after user authorization.
