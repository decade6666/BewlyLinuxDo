# Restore personal browsed-topic counts for drawer reads

## Goal

A signed-in user who genuinely opens a previously unvisited Linux.do topic in BewlyLinuxDo's drawer should receive the normal personal browsed-topic credit, subject to Discourse's own uniqueness, eligibility, processing, and statistics-refresh rules.

## Background and Evidence

- The user confirmed that the target is the **personal browsed-topic statistic**, not the public view counter.
- List clicks open a native same-origin topic iframe rather than navigating the top-level Discourse router (`src/contentScripts/views/App.vue:510-531`, `src/components/IframeDrawer.vue:178-188`).
- The load handler currently reveals the frame, installs Escape handling, and applies drawer styling, but has no extension-owned view fallback (`src/components/IframeDrawer.vue:96-100`). Native tracking can still work; an authenticated live failure has not been reproduced.
- Official `TopicViewItem.add` source, its duplicate-view regression test, and `UserStat.update_view_counts` establish that `topics_entered` comes from unique authenticated `topic_views`. Topic visit timestamps and post-reading timings are different mechanisms. Source URLs, limitations, and verification evidence are in `research/tracking-evidence.md`.
- The supplied redacted userscript is a reference, not deliverable code. Its forced-tab behavior, POST-first approach, and hardcoded client suppression window are not requirements.

## Requirements

| ID | Requirement and owning evidence | Acceptance |
|---|---|---|
| R1 | Provide a best-effort native-equivalent browser-view fallback only for a requested topic whose real content is present in an open drawer. A list click or iframe `load` alone must not be treated as proof of successful viewing (`src/components/IframeDrawer.vue:96-100`). | AC1, AC2 |
| R2 | Follow server-side distinct-topic semantics: revisiting an already-counted topic must not be represented as another distinct topic. Do not manufacture reading time, last-read progress, historical visits, or direct statistic changes. | AC3 |
| R3 | Restrict transport to the existing HTTPS Linux.do origin and the currently loaded, expected topic. Browser-managed session credentials stay in the browser; no copied tokens, background cross-origin proxy, private-data logging, or persistent tracking history. | AC2, AC4 |
| R4 | A failed or unconfirmed tracking attempt must not hide readable content, block drawer controls, count as verified personal credit, or suppress future real opens for hours. Stop resources when the frame changes or the drawer closes. | AC5 |
| R5 | Preserve canonical `/1` entry, native modifier/middle-click behavior, sandbox permissions, host history ownership, hidden chrome, scrolling, Escape, and the existing new-tab action (`src/sites/linuxDo.ts:605-627`, `src/contentScripts/views/App.vue:510-531`, `src/components/IframeDrawer.vue:102-120`). | AC6 |
| R6 | Prove the missing fallback with a failing behavior-level regression before implementation. Run unit, component-integration, regression, type, lint, coverage, build, and feasible real-browser checks; distinguish local request acceptance from backend statistic verification. | AC7 |

## Acceptance Criteria

- [x] AC1 / R1: Opening a valid requested topic and rendering its native title/body produces at most one in-flight/accepted fallback for that document and topic. Delayed native rendering is handled within a bounded observation period. (Automated tests; live: exactly one GET for the first opened topic.)
- [x] AC2 / R1, R3: Empty, challenge, login, error, blank, cross-origin, wrong-topic, and non-topic documents do not emit tracking requests. A hidden host tab does not claim user presence until it becomes visible within the observation limit. (Automated tests; live covers the eligible path, not the ineligible documents.)
- [x] AC3 / R2: Reopening the same topic does not claim another distinct-topic increment; no `/topics/timings`, bulk backfill, synthetic dwell time, or manual counter writes are introduced. Native server deduplication remains authoritative. (Live: a reopen sent one more request classified the same way; upstream user/topic uniqueness owns the distinct count.)
- [x] AC4 / R3: A single same-origin topic-JSON request has the native explicit browser-view headers and visit flag; no POST `/pageview`, external-site request, credential extraction, or unsafe redirect is added. (Live: `GET /t/3085205.json?track_visit=true`, 200, `Discourse-Track-View: true`, matching topic-id header, `x-discourse-trackview: 1`.)
- [x] AC5 / R4: Accepted, unconfirmed, failed, and skipped outcomes are observable without exposing private data. HTTP 200 without a tracking signal is not called confirmed credit. Timeouts, HTTP errors, close, navigation, and unmount clean up without stale callbacks or automatic request loops. (Automated tests; live diagnostic `idle → pending → accepted`.)
- [x] AC6 / R5: Existing drawer navigation and UI contracts remain green, including canonical URLs, exact sandbox, open/close/Escape, scroll lock, host URL restoration, and new-tab behavior. (Existing suites plus live Escape, new-tab, and scrolling checks.)
- [x] AC7 / R6: The regression fails for the absent request on the original component, not merely an import/setup error; it passes after implementation. New/changed tracking scope reaches at least 80% measured statements, branches, functions, and lines, comparable repository coverage does not decrease, and all required command results/blockers are recorded. Do not imply a pre-existing global coverage deficit was repaired by a scoped report.

## Scope and Decisions

- Implement a bounded fallback for the initial drawer topic document; leave native in-frame SPA navigation and native new tabs alone.
- Preserve the site's own legitimate public-view side effect of a browser-view event; the personal acceptance target does not justify a separate fake counter mechanism.
- Reuse existing URL validation. Keep the request in the content-script/iframe owner, not the extension background or global click listeners.
- Allow one testing-only dependency, `@vitest/coverage-v8@1.6.1`, **only if the user explicitly approves this final plan**. No runtime dependency, build-script, release, CI, settings, storage-schema, or permission change is proposed.
- Model A is explicitly approved as current `gpt-6.1-sol[1M]`. After plan approval B uses `sonnet`; its actual resolved model/cost must be recorded. A complex-task read-only review uses `fable`, currently mapped to `claude-opus-5-5[1M]`.
- All work stays in `/home/decade/BewlyLinuxDo-worktrees/fix-topic-view-tracking` on `fix/topic-view-tracking`; the original worktree's pending changes are excluded. No commit, push, merge, deletion, or publication is authorized by planning approval.

## Out of Scope

- Forcing links into new tabs, installing the userscript, or supporting IDCFlare/subdomains/new hosts.
- Patching Discourse internals, background traffic replay, tracking every iframe SPA transition, changing trust-level rules, or guaranteeing an immediate visual `+1` for repeated/ineligible topics.
- Solving a server outage, asynchronous job failure, or stale third-party statistics cache from extension code.
- Unrelated refactoring and raising unrelated legacy files' test coverage.

## Risks and Deferred Verification

- The deployment version and actual native iframe failure are not yet live-verified. The proposal adds a reliability fallback, not a claim that all iframe traffic is ignored.
- One extra topic-JSON payload may be downloaded per genuinely opened initial document. There is no periodic retry loop or persistent suppression cache.
- A newly accepted request can complete before asynchronous counter updates or cached profile/trust-level displays refresh. Revisit semantics must be checked with a genuinely unvisited topic.
- Dependencies are not installed. Authenticated browser verification may require a dedicated extension-loaded browser and manual login/Cloudflare interaction. If blocked, report the exact unverified scope; do not fabricate a successful live counter change.
- A missing or sub-80% existing global coverage baseline must be reported as a pre-existing constraint and escalated rather than silently weakening gates or broadening this repair.

## Artifact and Approval Status

- [x] Task creation and planning approved; personal statistic clarified.
- [x] Evidence reviewed, scope closed, and PRD convergence pass completed.
- [x] `design.md`, `implement.md`, and curated manifests prepared for final review.
- [x] User approved this final plan, including the single testing-only dependency, on 2026-10-28.
- [x] `task.py start` and relay dispatch completed.
- [x] Implementation, one fix round, A's automated verification, and independent read-only review completed; code review verdict is PASS with non-blocking follow-ups.
- [x] Live authenticated browser acceptance ran on 2026-10-28 against the freshly built Chromium extension. Request contract, header classification, diagnostic state, read-state change, Escape, new-tab, and scrolling all passed. The profile summary number stayed at `2,502`; upstream `UsersController#summary` caches the serialized summary for one hour, so an unchanged display right after the visit is expected. The post-cache recheck is the remaining observation and is not a code defect indicator.
- [ ] Repository-wide legacy lint errors (16, outside scope) and the low global coverage baseline remain disclosed; no commit was created before the wrap-up request.
- [ ] Commit, merge, push, archive, and worktree cleanup await the applicable explicit authorization; none were performed.
