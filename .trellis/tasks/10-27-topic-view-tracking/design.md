# Design: a bounded, native-equivalent drawer view fallback

Status: approved by the user on 2026-10-28, including the pinned testing-only coverage dependency. Task is in progress; model B implements only its declared write scope.

## 1. Evidence and boundary

See `research/tracking-evidence.md`. The personal `topics_entered` statistic is driven by authenticated `TopicViewItem` insertion, not merely `TopicUser.track_visit!` or post timing uploads. A successful native-style explicit browser-view request can drive the relevant event; an HTTP status or tracking header alone cannot prove a synchronous statistic increment.

The existing drawer loads a full native page. The design supplements that page's initial browser-view tracking without replacing its router, altering the host-history flow, observing all network traffic, or injecting a second script into the page world.

## 2. File ownership

Production changes:

- Add `src/sites/linuxDoTopicTracking.ts`: URL/content eligibility, one-request transport, bounded observation, result classification, deduplication, and cleanup.
- Update `src/components/IframeDrawer.vue`: own one tracker instance, forward actual frame loads, expose a non-sensitive diagnostic status, and stop it before iframe release/unmount.

Tests:

- Add `src/tests/linuxDoTopicTracking.spec.ts`: real helper behavior with mocked fetch/browser boundaries.
- Add `src/tests/linuxDoDrawerTracking.spec.ts`: mount the real Vue component and tracker with Vue's existing runtime; stub only unrelated button/new-tab boundaries and browser/network inputs.

Model A alone prepares task artifacts, decision log, and the explicitly approved testing dependency in `package.json` / `pnpm-lock.yaml`. Model B cannot modify those files or install dependencies. No change to `App.vue`, `linuxDo.ts`, the manifest, storage, sandbox, or build/test scripts is planned.

## 3. Tracker API

Use a small component-owned factory, not a singleton or persistent store:

```typescript
export type LinuxDoTopicTrackingStatus =
  | 'idle'
  | 'pending'
  | 'accepted'
  | 'unconfirmed'
  | 'failed'
  | 'skipped'

export interface LinuxDoTopicTrackingResult {
  status: LinuxDoTopicTrackingStatus
  reason?: string
  httpStatus?: number
}

export function createLinuxDoTopicVisitTracker(
  onResult: (result: LinuxDoTopicTrackingResult) => void,
): {
  onLoad: (frame: HTMLIFrameElement | null, expectedUrl: string) => void
  stop: () => void
}
```

Reason values must be a small internal enum/union or fixed strings, not raw response bodies, page text, URLs, tokens, or arbitrary error messages. Internal implementation can use several cohesive helpers; do not build a generic tracking framework.

## 4. Eligibility and bounded readiness

For an actual frame load:

1. Read the current same-origin `contentDocument`; null, inaccessible, closed, detached, or `about:blank` frames are ineligible.
2. Validate both the expected URL and the document's actual URL against the host's current HTTPS Linux.do origin, reusing `normalizeLinuxDoTopicUrl`. Extract the topic ID from its canonical result; require equal IDs, allowing the native server to correct a slug.
3. Require native topic content: `#topic-title` and `.topic-body .cooked` in that document. These markers are content evidence, not a substitute for URL/origin checks. Challenge/login/error pages must not qualify merely because the requested `src` was a topic URL.
4. If native content is not ready, watch only this document for at most 10 seconds. A hidden host tab waits for visibility within the same bound rather than setting `Discourse-Present` while hidden. Disconnect the observer/listener immediately when ready, ineligible, timed out, replaced, or stopped.
5. Before sending and before publishing any asynchronous result, recheck that the same frame/document/topic remains current. A generation/token guard prevents old completions from changing a newer frame's state.

No scan of the host topic list, artificial click, blanket document interceptor, private login-data extraction, or dependency on an unverified username meta tag is required.

## 5. Request contract

Send exactly one GET for an eligible document/topic attempt:

```text
https://linux.do/t/<topic-id>.json?track_visit=true
```

Required options and headers:

```text
method: GET
credentials: same-origin
cache: no-store
redirect: error
signal: per-attempt AbortController, maximum 8000 ms
Accept: application/json
X-Requested-With: XMLHttpRequest
Discourse-Present: true
Discourse-Track-View: true
Discourse-Track-View-Topic-Id: <validated topic-id>
```

This is a native-equivalent browser-view event on a topic actually opened by the user. Its normal public-view accounting side effect is unavoidable and legitimate; server uniqueness/rate controls remain authoritative. Anonymous server handling cannot create personal credit and must never be reported as a verified personal increment.

Do not send POST `/pageview`, `forceLoad`, fabricated timings, an embed marker, a generated tracking session, or multiple alternative endpoints. No CSRF token is necessary for this same-origin GET; do not collect or persist one. Do not add a cross-origin background bridge or permit redirect-following that weakens the validated destination.

## 6. Results, deduplication, and failure

- `pending`: the single eligible request is in flight.
- `accepted`: an OK JSON response has the requested topic ID and at least one native tracking response header (`X-Discourse-TrackView` or `X-Discourse-BrowserPageView`) equals `1`.
- `unconfirmed`: an otherwise valid response lacks a positive tracking signal. HTTP 200 alone is not accepted proof.
- `failed`: HTTP errors, invalid/mismatched JSON, transport errors, or request timeout. Report only a fixed reason and optional status.
- `skipped`: ineligible/not-ready/hidden/replaced documents, without claiming success.

Even `accepted` means the browser-view request was accepted, NOT that the personal counter has already changed. Only a live backend/profile observation with an eligible unvisited topic can establish that outcome.

Deduplicate concurrent and accepted calls for the same document/topic inside the component-owned tracker. Do not mark failure/unconfirmed as long-lived success. A subsequent real open or load can try again, but there is no periodic retry loop and no localStorage/sessionStorage history. If native tracking already succeeded, Discourse's unique user/topic record prevents another distinct-topic increment.

`stop()` is idempotent: clear the readiness and fetch timers, disconnect the observer, remove the visibility listener, abort the request, and invalidate pending callbacks. Changing document/topic first stops the old attempt. Closing/unmounting calls `stop()` before existing iframe resource release; do not emit stale accepted/error states after teardown.

## 7. Component integration and observability

Keep the existing `handleIframeLoad` responsibilities and exact sandbox contract. Add tracker forwarding without moving history into the component. Reset/stop appropriately before `about:blank`, close, or unmount.

A local result ref exposes only `status` through an iframe `data-bewly-topic-tracking` attribute. This is a diagnostic hook, not a new success notification or visible product setting. It makes failed and unconfirmed outcomes inspectable without introducing a logging dependency or leaking page/user data. Preserve the existing hidden-chrome import/call and new-tab `props.url` semantics.

## 8. Validation and coverage setup

The first RED test mounts the original component, supplies an actually eligible frame document, dispatches load, and expects the missing explicit browser-view request. It must fail because no request occurs, not because a module/import or test harness is broken.

Then add helper cases, implement the smallest GREEN change, and run the commands in `implement.md`. No `@vue/test-utils` dependency is needed; use `createApp`, `h`, and `nextTick` already present in Vue.

Subject to explicit plan approval, A adds only `@vitest/coverage-v8@1.6.1` as a pinned dev dependency matching the locked Vitest version. Install with scripts disabled to avoid changing shared Git hooks. Do not edit build scripts or test configuration to hide failures. Capture a comparable whole-source baseline before B changes production code; require no decrease, and require at least 80% coverage for the changed tracking/helper and component scope. Report any pre-existing global sub-80% baseline separately; do not call scoped coverage global coverage.

## 9. Browser acceptance and rollback

A must attempt a real extension-loaded browser flow after building: signed-in user, genuinely unvisited topic, native content visible, one tracking request, correct header classification, eventual personal count change, same-topic reopen without another distinct increment, and existing close/Escape/history behavior. Do not inspect credentials or solve login/Cloudflare automatically. If the required browser/session cannot be obtained, record the specific E2E limitation and do not claim a verified live fix.

Rollback removes only this tracker integration and its new helper/tests, leaving native tracking/navigation untouched. Do not perform rollback, dependency removal, file deletion, commits, or worktree cleanup without the required user authorization. No deployment, release, or migration is part of this task.
