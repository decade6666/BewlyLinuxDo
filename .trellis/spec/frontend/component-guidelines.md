# Component Guidelines

> How components are built in this project.

---

## Overview

This project injects a Vue app into Linux.do through a content-script Shadow DOM. Components must keep extension overlays scoped, accessible, and explicit about browser-side side effects. Top-level page history and DOM cleanup coordination belong in `src/contentScripts/views/App.vue`, while reusable drawer UI stays in `src/components/IframeDrawer.vue`.

---

## Scenario: Linux.do Drawer and Floating Controls

### 1. Scope / Trigger

- Trigger: adding or changing Linux.do overlay controls, iframe drawer buttons, or the floating settings entry.
- Applies to `src/contentScripts/views/App.vue`, `src/components/IframeDrawer.vue`, and `src/tests/linuxDoMigration.spec.ts`.
- This is a component contract because z-index, pointer events, and button ownership determine whether the original Linux.do page or iframe content can hide extension controls.

### 2. Signatures

Iframe drawer component API:

```typescript
const props = defineProps<{
  url: string
  title?: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()
```

Content-script overlay template contract:

```text
<button class="linux-do-settings-button" type="button" />
<section v-if="showSettingsPanel" class="linux-do-settings-panel" role="dialog" />
<div v-if="showIframeDrawer" id="bewly-wrapper" class="linux-do-drawer-root">
  <div class="linux-do-drawer">
    <IframeDrawer :url="iframeDrawerURL" @close="handleDrawerClose" />
  </div>
</div>
```

Drawer control contract:

```text
<Button @click="handleOpenInNewTab">{{ drawerLabels.openInNewTab }}</Button>
<Button @click="handleClose">{{ drawerLabels.close }} <kbd>Esc</kbd></Button>
```

### 3. Contracts

| Item | Contract |
|------|----------|
| `IframeDrawer.url` | The same Linux.do topic URL used by the iframe and the “Open in new tab” button. |
| `IframeDrawer.close` emit | Emits only after close animation and iframe resource release complete. |
| Drawer header | Uses `.iframe-drawer-header`, absolute top positioning, `pointer-events: none` on the header container, and `pointer-events: auto` on buttons. |
| Drawer content | Uses `.iframe-drawer-content` with explicit `:style="{ top: drawerTopOffset }"` so iframe content starts below the header when controls are visible. |
| Drawer loading state | While the drawer is open and real topic content has not yet rendered (`contentReady` false), `.iframe-drawer-loading` overlays the content area with the same top offset as `.iframe-drawer-content`, an animated spinner (`i-svg-spinners:ring-resize`), and a localized label (`en`, `cmn-CN`, `cmn-TW`, `jyut`) announced via `role="status"` / `aria-live="polite"`. It disappears when the iframe document contains the topic content markers (`#topic-title` + `.topic-body .cooked`, shared through `hasLinuxDoTopicContent` from `src/sites/linuxDoTopicTracking.ts`), when the iframe `load` event fires, when the document reaches `readyState === 'complete'`, or when the drawer closes. |
| Drawer iframe sandbox | `sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"`. `allow-popups` lets in-post links (`window.open` / `target="_blank"`) open new tabs; `allow-popups-to-escape-sandbox` keeps those tabs out of the sandbox so external pages load normally. Never add `allow-top-navigation*`. The iframe `src` is always a same-origin linux.do URL (validated by `normalizeLinuxDoTopicUrl`), so these tokens do not widen the iframe's reach over the host page. |
| Drawer buttons | Only “Open in new tab” and “Close / Esc” are allowed. The legacy “Copy link” button and clipboard behavior are removed. |
| Drawer hidden chrome | `IframeDrawer.vue` must not wait for the iframe `load` event before showing content: a 50 ms readiness watcher polls `iframeRef.value?.contentDocument`, injects `applyLinuxDoDrawerChrome(...)` from `src/sites/linuxDo.ts` as soon as the real (non-`about:blank`) document has a `head`, and sets `showIframe = true` once `readyState !== 'loading'` or the topic content markers appear. The loading indicator stays up until the topic content markers are present, `readyState === 'complete'`, `load` fires, or the drawer closes. `handleIframeLoad` still calls `applyLinuxDoDrawerChrome(iframeRef.value?.contentDocument)` as an idempotent fallback, reveals the frame, marks content ready, and starts the topic-view tracker on `load`. The watcher stops when content is ready, on close, and on unmount. The content script never runs inside the drawer sub-frame (manifest has no `all_frames`), so the host injects one `<style id="bewly-drawer-hidden-chrome">` into the same-origin iframe document to hide Linux.do's own full site header (`.d-header`) and left sidebar (`.sidebar-wrapper`). The injected style also collapses the Discourse sidebar grid column and sets an opaque iframe document background, so host-page chrome cannot show through empty iframe regions. The injector is null-safe and idempotent (single style per document). It must not touch the host page or the extension Shadow DOM. The drawer backdrop is opaque so host-page chrome cannot show through while the drawer is open. |
| Floating settings button | Uses `.linux-do-settings-button`, fixed bottom-right placement, and `z-index: 2147483646`. |
| Drawer root | Uses `.linux-do-drawer-root`, fixed full-screen placement, `z-index: 2147483647`, and is mounted only while `showIframeDrawer` is true. |
| Settings panel | Uses `role="dialog"`, localized labels, and checkbox bindings to shared settings fields. |

### 4. Validation & Error Matrix

| Condition | Expected behavior |
|-----------|-------------------|
| Linux.do page loads and no drawer is open | Floating settings button is visible; `#bewly-wrapper` is absent. |
| Settings button is clicked | Settings panel appears above the page and below the drawer z-index. |
| Drawer opens | Drawer root covers the page with an opaque backdrop; iframe content cannot cover the extension-owned header buttons; linux.do's iframe header/sidebar chrome remains hidden. |
| Drawer iframe loads slowly or fails | Header buttons remain visible because they are not inside the iframe content area. The loading indicator (spinner + localized label) fills the content area instead of an empty dark panel until topic content renders; the iframe is revealed once the document is interactive (or content appears) even if `load` has not fired. |
| Drawer readiness watcher or early reveal removed | Treat as a regression; the drawer reverts to a dark empty panel until the full iframe `load` event completes. |
| User presses `Esc` in the window or iframe | Drawer closes through `handleClose` and releases iframe resources. |
| User clicks “Open in new tab” | Opens `props.url` in a new tab and then closes the drawer. |
| User clicks an in-post link that opens a new tab | The browser opens the link in a new, non-sandboxed tab after Linux.do’s external-link confirmation. |
| Drawer iframe sandbox drops `allow-popups`/`allow-popups-to-escape-sandbox` | Treat as a regression; in-post links silently fail to open a new tab. |
| `allow-top-navigation*` appears in the drawer iframe sandbox | Treat as a regression; in-post links can navigate the top page out of the drawer. |
| Copy-link behavior appears in the drawer | Treat as a regression; remove clipboard logic and localized copy labels. |
| Top-level history calls appear in `IframeDrawer.vue` | Treat as a regression; history belongs in the content-script app. |
| Drawer opens on a topic | Inside the iframe the Linux.do full site header (`.d-header`) and left sidebar (`.sidebar-wrapper`) are hidden via the injected style; the host page (no drawer) keeps them. |
| `applyLinuxDoDrawerChrome` call or `~/sites/linuxDo` import removed from `IframeDrawer.vue` | Treat as a regression; the drawer reverts to showing Linux.do's sidebar and header icons. |

### 5. Good/Base/Bad Cases

- Good: floating settings button is always mounted inside the Shadow DOM, drawer root is only mounted while open, and drawer header controls stay outside the iframe content flow.
- Base: a new drawer button is added only if it does not require top-level page history or clipboard side effects.
- Bad: iframe drawer controls depend on UnoCSS dynamic classes that can be purged, or the iframe content is positioned from `top: 0` and covers the header.

### 6. Tests Required

- Source regression: assert `App.vue` contains `class="linux-do-settings-button"` and the wrapper opening tag includes `v-if="showIframeDrawer"`.
- Source regression: assert `IframeDrawer.vue` imports `Button`, contains `handleOpenInNewTab` and `handleClose`, and does not contain `copyLink`, `clipboard`, or localized “Copy link” text.
- Source regression: assert `IframeDrawer.vue` does not call `history.pushState`, `history.replaceState`, or `history.back`.
- Source regression: assert `IframeDrawer.vue` contains the exact `sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"` string; `linuxDoMigration.spec.ts` asserts it verbatim, so update that assertion in lockstep with any sandbox change.
- Source regression: assert `IframeDrawer.vue` imports `applyLinuxDoDrawerChrome` from `~/sites/linuxDo` and calls it with `iframeRef.value?.contentDocument` (in the readiness path and/or `handleIframeLoad`).
- Behavior: assert `applyLinuxDoDrawerChrome` injects a single `<style id="bewly-drawer-hidden-chrome">` covering `html, body` opaque background, `.sidebar-wrapper`, full `.d-header`, `#main-outlet-wrapper` grid-column collapse, and `#main-outlet` full-width placement; assert it is idempotent and null-safe.
- Behavior: in `src/tests/iframeDrawerReveal.spec.ts` assert the loading indicator (spinner + localized label per locale) is visible immediately, the iframe is hidden until the same-origin document is interactive (or topic content appears) and reveals without `load`, the indicator remains after reveal until topic content markers render, drawer chrome is injected while `readyState` is `loading`, `load` still reveals and clears the indicator as a fallback, closing during loading removes the indicator and stops polling timers, and early reveal alone sends no tracking request.
- Behavior/build validation after component changes: run targeted `src/tests/iframeDrawerReveal.spec.ts`, `src/tests/linuxDoDrawerTracking.spec.ts`, `src/tests/linuxDoMigration.spec.ts`, `pnpm typecheck`, `pnpm lint`, and `pnpm build` when packaging is affected.
- Manual browser check when possible: verify the settings button is visible on Linux.do and drawer controls remain visible over the iframe.

### 7. Wrong vs Correct

#### Wrong

```text
<div v-if="show" class="iframe-drawer-content" style="top: 0">
  <iframe :src="props.url" />
  <Button @click="copyLink">Copy link</Button>
</div>
```

The iframe can cover controls, and the drawer reintroduces removed clipboard behavior.

#### Correct

```text
<div v-if="headerShow" class="iframe-drawer-header" pointer-events-none>
  <Button pointer-events-auto @click="handleOpenInNewTab">{{ drawerLabels.openInNewTab }}</Button>
  <Button pointer-events-auto @click="handleClose">{{ drawerLabels.close }}</Button>
</div>
<div v-if="show" class="iframe-drawer-content" :style="{ top: drawerTopOffset }">
  <iframe :src="props.url" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" />
</div>
```

The header owns controls, iframe content starts below the header, and only approved drawer actions remain.

---

## Scenario: Linux.do Topic Drawer URL Canonicalization

### 1. Scope / Trigger

- Trigger: changing how Linux.do topic-list clicks resolve the URL that enters the iframe drawer.
- Applies to `src/sites/linuxDo.ts`, `src/contentScripts/views/App.vue`, `src/components/IframeDrawer.vue`, and `src/tests/linuxDoMigration.spec.ts`.
- This is a cross-boundary contract because the site helper decides the topic URL, `App.vue` stores it in drawer/history state, and `IframeDrawer.vue` reuses the same URL for the iframe and the “Open in new tab” action.

### 2. Signatures

Site helper boundary:

```typescript
export function normalizeLinuxDoTopicUrl(input: string, baseUrl: string): string | null
export function findLinuxDoTopicLink(target: EventTarget | null, baseUrl: string): string | null
```

Drawer entry flow:

```typescript
const topicUrl = findLinuxDoTopicLink(getClickTarget(event), location.href)
openIframeDrawer(topicUrl)
```

Drawer button reuse:

```typescript
function handleOpenInNewTab() {
  openLinkToNewTab(props.url)
}
```

### 3. Contracts

| Item | Contract |
|------|----------|
| `normalizeLinuxDoTopicUrl` input scope | Accepts same-origin Linux.do topic URLs only; non-topic or cross-origin URLs return `null`. |
| Topic canonicalization | Any accepted topic URL is rewritten to `https://linux.do/t/<slug>/<topic-id>/1`. Bare topic URLs, floor-suffixed URLs, and placeholder slugs like `/t/-/123` all normalize to `/1`. |
| Search/hash stripping | Accepted topic URLs must clear `search` and `hash` so drawer entry does not jump to a specific reply or carry tracking parameters. |
| Canonicalization boundary | Linux.do-specific `/1` rewriting belongs in `src/sites/linuxDo.ts`; `App.vue` must not hand-build topic URLs. |
| Drawer/history propagation | `App.vue` stores and reopens the canonicalized topic URL, but keeps `baseUrl` unchanged so list-page restore behavior is preserved. |
| Drawer new-tab action | `IframeDrawer.vue` reuses the same canonicalized `props.url`; do not store a second “original click URL” unless the product requirement changes. |

### 4. Validation & Error Matrix

| Condition | Expected behavior |
|-----------|-------------------|
| Input is `/t/slug/123` | Normalize to `https://linux.do/t/slug/123/1`. |
| Input is `/t/slug/123/9` | Normalize to `https://linux.do/t/slug/123/1`. |
| Input is `/t/slug/123?foo=bar#post-9` | Normalize to `https://linux.do/t/slug/123/1`. |
| Input is `/t/-/123` | Normalize to `https://linux.do/t/-/123/1`. |
| Input is `/u/example` or `/c/general/5` | Return `null`; do not open the drawer. |
| `App.vue` rewrites `baseUrl` together with `topicUrl` | Treat as a regression; closing/restoring the list page can lose the original list route state. |
| A second original-topic URL state is added only for the new-tab button | Treat as a regression unless the product explicitly requires different drawer and new-tab semantics. |

### 5. Good/Base/Bad Cases

- Good: the site helper returns a canonical `/1` topic URL, `App.vue` passes it through unchanged, and `IframeDrawer.vue` opens that same URL in both the iframe and the new-tab action.
- Base: a topic link already ends with `/1`; the helper still returns the canonical `/1` form without search/hash.
- Bad: `App.vue` appends `/1` itself, or the helper preserves `#post-*` / query parameters that can scroll the drawer to a middle reply.

### 6. Tests Required

- `src/tests/linuxDoMigration.spec.ts`: assert `normalizeLinuxDoTopicUrl()` canonicalizes bare topic URLs, floor-suffixed URLs, query/hash URLs, and `/t/-/123` to `/1`.
- `src/tests/linuxDoMigration.spec.ts`: assert `findLinuxDoTopicLink()` canonicalizes nested-click topic targets with floor/query/hash to `/1`.
- `src/tests/linuxDoMigration.spec.ts`: keep negative non-topic URL cases green.
- Source regression: keep `App.vue` routed through `findLinuxDoTopicLink(getClickTarget(event), location.href)` and `openIframeDrawer(topicUrl)` rather than inlining Linux.do URL rewriting.
- Validation commands after changing this contract: `pnpm exec vitest run src/tests/linuxDoMigration.spec.ts`, `pnpm typecheck`, and file- or repo-level lint appropriate to the touched paths.

### 7. Wrong vs Correct

#### Wrong

```typescript
const topicUrl = findLinuxDoTopicLink(getClickTarget(event), location.href)
const normalizedTopicUrl = `${topicUrl}/1`
openIframeDrawer(normalizedTopicUrl)
```

This duplicates site-specific URL logic in `App.vue`, mishandles existing floor/query/hash state, and makes drawer/history behavior drift from the site helper.

#### Correct

```typescript
const topicUrl = findLinuxDoTopicLink(getClickTarget(event), location.href)

if (!topicUrl)
  return

openIframeDrawer(topicUrl)
```

```typescript
export function normalizeLinuxDoTopicUrl(input: string, baseUrl: string): string | null {
  // site helper owns Linux.do topic canonicalization to `/1`
}
```

The site helper is the single source of truth for Linux.do topic canonicalization, while `App.vue` only propagates the resolved drawer URL.

---

## Scenario: Linux.do Drawer Topic-View Tracking

### 1. Scope / Trigger

- Trigger: changing the drawer's initial-topic browser-view fallback, its transport, or iframe teardown.
- Applies to `src/sites/linuxDoTopicTracking.ts`, `src/components/IframeDrawer.vue`, and their dedicated tracking tests. Native in-frame SPA navigation remains owned by Discourse.

### 2. Signatures

```typescript
export function createLinuxDoTopicVisitTracker(
  onResult: (result: LinuxDoTopicTrackingResult) => void,
): LinuxDoTopicVisitTracker
// tracker.onLoad(frame: HTMLIFrameElement | null, expectedUrl: string): void
// tracker.stop(): void
```

### 3. Contracts

| Boundary | Required behavior |
|---|---|
| Eligibility | Reuse `normalizeLinuxDoTopicUrl`; expected and actual document URLs must resolve to the same HTTPS Linux.do topic ID. Slug correction is allowed. Require a connected frame, the same accessible document, `#topic-title`, and `.topic-body .cooked`. |
| Readiness | Observe only the requested document for at most 10 seconds; do not claim presence while the host tab is hidden. Detach the readiness deadline, observer, and visibility listener when dispatch starts. |
| Request | One same-origin GET `/t/<id>.json?track_visit=true`, `cache: no-store`, `redirect: error`, browser-managed `credentials: same-origin`; headers `Accept: application/json`, `X-Requested-With: XMLHttpRequest`, `Discourse-Present: true`, `Discourse-Track-View: true`, and validated `Discourse-Track-View-Topic-Id`. |
| Request lifetime | A separate 8-second abort bound includes response-body consumption and classification, not merely receipt of headers. Pending visibility callbacks cannot start a second request. |
| Completion | Recheck connected frame, document identity, generation, and actual topic URL before recording/publishing outcomes; an old topic/document cannot receive a later accepted result. |
| Accounting | Server-side user/topic uniqueness owns distinct-topic counting. Visit timestamps alone are not `topics_entered`; no fake `/topics/timings`, bulk replay, POST `/pageview`, or persistent client tracking history. |
| Ownership | One tracker per mounted drawer. `stop()` is idempotent and terminal for that instance; abort/detach it before `about:blank` resource release and on unmount. Never move host history into the drawer. |
| Diagnostics | Expose only the fixed status through `data-bewly-topic-tracking`; do not expose tokens, page text, user data, raw errors, or claim a verified personal increment from request classification. |

### 4. Validation & Error Matrix

| Condition | Outcome |
|---|---|
| Blank, inaccessible, detached, cross-origin, wrong-topic, challenge, or login document | Skip; do not send merely because `src` was a topic URL. |
| Native content/visibility never becomes eligible within readiness bound | `skipped` with a fixed reason; no automatic retry loop. |
| Valid JSON with matching topic ID and either `x-discourse-trackview` or `x-discourse-browserpageview` equal to `1` | `accepted` request classification, not proof of a synchronous personal-counter increment. |
| Valid matching JSON without a positive tracking signal | `unconfirmed`; HTTP 200 is insufficient. |
| HTTP, JSON, network, or timeout failure | `failed` with a fixed reason and optional HTTP status; do not block readable content or suppress later real opens for hours. |
| SPA topic changes before send or frame/document changes before completion | Discard old work; do not add fallback tracking for the newly navigated SPA topic. |

### 5. Good/Base/Bad Cases

- Good: a first rendered topic gets one explicit native-equivalent view request, whose acceptance and eventual personal credit are verified separately.
- Base: native tracking already counted the topic; server uniqueness prevents another distinct-topic increment.
- Bad: a visibility toggle dispatches twice, the readiness deadline cancels an otherwise timely request, the body outlives its abort bound, or an old document publishes acceptance after replacement.

### 6. Tests Required

- Helper regressions: initial eligibility/headers/results, delayed content, hidden tabs, duplicate pending/accepted loads, retry on a later load, abort, and cleanup.
- Lifecycle regressions: repeated visibility transitions while pending; readiness near 10 seconds followed by a normal response; response body stalled past 8 seconds; same-document topic changes before dispatch; document replacement before completion.
- Real-component integration: diagnostic attribute, actual load wiring, and pending-work cancellation through close, Escape, new-tab action, and unmount. Keep existing sandbox/chrome/URL/history regression tests green.
- Live personal-counter acceptance requires the freshly built extension, an authenticated user, and a genuinely unvisited topic. Report browser/login/network blockers explicitly; mocked DOM and tracking headers cannot substitute for this observation.
- Do not treat an unchanged profile count within one hour of the visit as failure: `UsersController#summary` caches the serialized summary for one hour, so confirm after cache expiry or read `topic_views`/`user_stats` directly.

### 7. Wrong vs Correct

Wrong: treat visibility changes as permission to dispatch again and leave the content-readiness deadline active during the request.

```typescript
sendAttemptRequest(attempt)
```

Correct: guard the pending phase and detach readiness resources before starting the independently bounded request.

```typescript
if (attempt.finished || attempt.requestDispatched)
  return
attempt.requestDispatched = true
detachReadinessWatchers(attempt)
```

---

## Component Structure

- Use `<script setup lang="ts">` for Vue single-file components.
- Keep browser side effects in the content-script app unless the component owns the DOM resource it is cleaning up.
- Release iframe resources on component unmount and before emitting close.

---

## Props Conventions

- Define component props with `defineProps<{ ... }>()` and event payloads with `defineEmits<{ ... }>()`.
- Keep reusable component props minimal; `IframeDrawer` accepts a URL and emits close, while parent state controls route/history.

---

## Styling Patterns

- Prefer stable class names for injected overlay boundaries and critical layout offsets.
- Do not rely on generated dynamic utility classes for iframe/header separation where missing CSS would hide controls.
- Use CSS variables from `.linux-do-extension-root` for colors, radius, and top-bar height.

---

## Accessibility

- Icon-only buttons must have `aria-label`.
- Settings panels opened by a button should use `role="dialog"` and localized accessible labels.
- Drawer close remains keyboard-accessible through `Esc`.

---

## Common Mistakes

- Mounting a full-screen fixed wrapper before the drawer is open.
- Putting drawer action buttons inside the iframe content region.
- Reintroducing clipboard/copy-link behavior in `IframeDrawer.vue`.
- Handling top-level browser history inside reusable drawer components instead of `App.vue`.
- Tightening the drawer iframe sandbox (dropping `allow-popups` / `allow-popups-to-escape-sandbox`) so in-post links can no longer open new tabs.
- Adding `allow-top-navigation*` to the drawer iframe, letting in-post links navigate the whole page out of the drawer.
- Changing the iframe sandbox string without updating its verbatim assertion in `linuxDoMigration.spec.ts`.
