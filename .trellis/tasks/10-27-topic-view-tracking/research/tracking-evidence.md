# Evidence: personal browsed-topic counts and drawer tracking

## Confirmed outcome

The user explicitly selected the personal browsed/visited-topic statistic (profile or trust-level progress), not the public topic view count, as the acceptance target. Only first visits to genuinely new topics should increase a distinct-topic count.

## Repository evidence

- `src/contentScripts/views/App.vue:510-531`: an unmodified left click on a topic-list page opens the drawer and changes host history rather than invoking the native top-level Discourse router.
- `src/sites/linuxDo.ts:605-627`: drawer URLs are same-origin Linux.do topic URLs canonicalized to `/1`, without search/hash. Preserve that contract.
- `src/components/IframeDrawer.vue:96-100`: load reveals the frame, adds Escape handling, and applies drawer chrome; there is no extension-owned view-tracking fallback.
- `src/components/IframeDrawer.vue:178-188`: the frame loads a full native topic page. Native tracking may already work; missing extension fallback is not proof of an always-reproducible native defect.
- `src/contentScripts/index.ts:32-38`: the extension initializes only in the top frame. A scoped search of `src/sites`, `src/contentScripts`, and `IframeDrawer.vue` found no `pageview`, `track_visit`, `topics/timings`, `Discourse-Track`, or `trackTopicView` implementation.
- Existing specs independently require preserving sandbox tokens, canonical `/1`, link modifiers, history ownership, scroll locking, and iframe cleanup.

## Counter mechanism: verified upstream source and tests

These are public upstream `main` sources, not identification of the version deployed on Linux.do. Context7 was queried first; it did not expose the counter implementation, so the relevant source and tests were inspected directly.

### Personal statistic and public views share the browser-view event

- [TopicViewItem source](https://github.com/discourse/discourse/blob/main/app/models/topic_view_item.rb): `add` inserts into `topic_views` only when the user/topic pair does not already exist. A successful new authenticated insertion increments `UserStat.topics_entered`. The same routine updates public view aggregates.
- [TopicViewItem regression tests](https://github.com/discourse/discourse/blob/main/spec/models/topic_view_item_spec.rb): adding the same user's topic twice leaves `user.user_stat.topics_entered` at **1**.
- [UserStat source](https://github.com/discourse/discourse/blob/main/app/models/user_stat.rb): `update_view_counts` recomputes `topics_entered` from `topic_views`, independently confirming its data source.
- The server uses user/topic uniqueness plus a Redis guard controlled by `SiteSetting.topic_view_duration_hours`. Do not substitute a hardcoded eight-hour client suppression period or assume the deployment's configured duration.

### `track_visit=true` alone does not establish this statistic

- [TopicsController source](https://github.com/discourse/discourse/blob/main/app/controllers/topics_controller.rb): HTML visits, or authenticated JSON requests with `track_visit`, call `TopicUser.track_visit!`. Separately, `defer_topic_view` calls `TopicViewItem.add` after topic-visibility checks.
- [TopicUser source](https://github.com/discourse/discourse/blob/main/app/models/topic_user.rb) and [tests](https://github.com/discourse/discourse/blob/main/spec/models/topic_user_spec.rb): `track_visit!` initializes/updates visit timestamps and emits a first-visit event. That is not the `topic_views` insertion above.
- [PostTiming source](https://github.com/discourse/discourse/blob/main/app/models/post_timing.rb): post read durations and last-read progress are another mechanism. Never fabricate or replay these timings to fix a topic count.

### The profile summary endpoint caches counts for one hour

- [UsersController#summary](https://github.com/discourse/discourse/blob/main/app/controllers/users_controller.rb) serves the JSON summary through `Discourse.cache.fetch(summary_cache_key(@user), expires_in: 1.hour)`; the key includes user id, viewer id, and locale. The stable `v3.5.0` release has the same shape.
- [UserSummarySerializer](https://github.com/discourse/discourse/blob/main/app/serializers/user_summary_serializer.rb) reads `topics_entered`, `posts_read_count`, and related counters from `user_stat`, i.e. from that cached payload.
- Consequence: an unchanged profile number immediately after a successful visit is expected for up to an hour and is not evidence that `TopicViewItem.add` failed. Live acceptance must either wait for cache expiry or read `topic_views`/`user_stats` directly.

### Explicit browser-view headers are the relevant compatibility path

- [Native Ajax source](https://github.com/discourse/discourse/blob/main/frontend/discourse/app/lib/ajax.js): native topic-view Ajax can carry `Discourse-Track-View: true`, `Discourse-Track-View-Topic-Id`, and `Discourse-Present`.
- [RequestTracker source](https://github.com/discourse/discourse/blob/main/lib/middleware/request_tracker.rb): successful explicit tracking is classified as a browser pageview; an ordinary HTML GET alone can be only a legacy view. The browser-view branch defers topic-view accounting.
- `X-Discourse-TrackView` and `X-Discourse-BrowserPageView` describe request classification, not a synchronous guarantee that `topics_entered` changed.
- Current upstream excludes POST `/pageview` from deferred-header classification. Therefore do not copy the userscript's POST-first strategy or infer success from HTTP 204/200 alone.
- [Page tracker](https://github.com/discourse/discourse/blob/main/frontend/discourse/app/lib/page-tracker.js) did not establish any universal iframe suppression rule. Do not claim that Discourse always ignores iframes.

## Design implication, not live diagnosis

A narrow fallback can send one explicit same-origin topic-JSON tracking request after the requested topic's native content is actually present in the drawer. It should not send on the initial list click, a challenge/login/error page, a failed load, `about:blank`, or an unrelated navigation. Server uniqueness prevents revisiting the same topic from becoming another distinct topic.

This is a proposed reliability fix for the reported symptom. An authenticated before/after live comparison has not been run; do not present the root cause or backend counter increment as live-verified. A real-browser check must use an unvisited topic and allow asynchronous server processing.

## Environment and verification boundaries

- Relay entry tools pass: Trellis `0.6.17`, Claude Code `2.1.309`, channel spawn support, and a tracked implement role card. The isolated worktree has the committed Trellis `0.6.5` runtime; the original worktree's unrelated `0.6.17` migration changes were not copied or altered.
- Model A is explicitly approved as current `gpt-6.1-sol[1M]`. Sonnet's environment alias is unset; B's actual resolved model must come from its worker result, not assumption. `fable` maps to `claude-opus-5-5[1M]` for independent review.
- Node `v24.14.1` and pnpm `9.5.0` are available. The task worktree's locked dependencies and the user-approved pinned dev-only `@vitest/coverage-v8@1.6.1` are installed with lifecycle scripts disabled. B must not install anything or edit package/lock files.
- Baseline: 11 test files / 290 tests pass; `pnpm typecheck` passes. The approved dependency/task-doc scope passes ESLint. Repository-wide `pnpm lint` has **16 pre-existing errors** under archived tasks and `.trellis/workspace/home`; do not fix those files. A fixed only this task's newline after the older task runtime rewrote it.
- Valid whole-source baseline: statements **13.35%**, branches **67.62%**, functions **54.95%**, lines **13.35%**. `IframeDrawer.vue` starts at 0% in all four metrics. Require no decrease and the separate changed-scope 80% gate; do not claim the pre-existing whole repository is already 80% covered. The immutable comparison copy is `/tmp/bewly-topic-view-relay.ljOq8R/coverage-baseline-summary.json` (read-only for B).
- `vite.config.ts:18` sets root to `src`; coverage include globs are root-relative and report paths in `implement.md` are absolute via `$PWD`. An earlier `src/**/*` pattern produced an empty 0% report under `src/node_modules`; that is NOT the baseline. A also corrected unsupported `pnpm test --pool...` shorthand to the verified `pnpm exec vitest run ...` command. Use the corrected artifact commands.
- No production code has changed at baseline. No build or live browser acceptance has run. There is no Linux browser launcher on PATH; the Windows Chrome executable exists, but attempting PowerShell invocation fails with `Exec format error`, so Windows interop is unavailable here. The default extension-less MCP browser cannot prove extension behavior. A owns reporting/attempting live validation; B must not claim it or investigate unrelated private browser state.
- An obsolete upstream `topic.hbs` URL returned 404 and the inspected head partial did not establish a login-meta contract. Neither is used as evidence. The fallback must not depend on an unverified `discourse-username` meta tag.
- Existing current code/specs already record the relevant historical drawer decisions, so no raw session-history search was needed.
