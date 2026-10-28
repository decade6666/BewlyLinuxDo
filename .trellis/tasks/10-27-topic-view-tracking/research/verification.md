# Main-session verification after relay fix round 1

Date: 2026-10-28. Worktree: `/home/decade/BewlyLinuxDo-worktrees/fix-topic-view-tracking`, branch `fix/topic-view-tracking`. Base commit: `2db769d81d1c30c7c0229c77b6e6047c33d6c751`.

## Scope and history

- A compared git status and A-owned SHA256 snapshots before/after both worker rounds. B changed only the four permitted source/test files; package/lock changes belong to A's approved coverage setup. No worker commits were created.
- A read the actual component diff, the new helper and both test files, then compared fix-round files against saved copies. A did not fix production code inline.
- A added the executable tracking contract to the existing frontend component guide after verifying the implementation. Independent read-only review completed with PASS; its remaining non-blocking suggestions are recorded below.

## Initial RED evidence (reported by B)

- B's initial final channel message (seq 101) records `pnpm exec vitest run src/tests/linuxDoDrawerTracking.spec.ts -t 'sends the native-equivalent browser-view request...'` against the original component, before production changes.
- The mount/load fixture worked and failed at the behavioral assertion: `expected "spy" to be called 1 times, but got 0 times`. This was an absent tracking request, not a module/import failure.
- A did not independently rerun that original-component RED command. A inspected the baseline component/diff, reran the final GREEN suite, and separately reproduced the five lifecycle failures before B's fix round and their success afterwards. Do not relabel B's RED report as an A-executed command.

## Commands A ran and observed results

Run from the task worktree unless a temporary path is shown. Complete coverage commands are in `implement.md`; report paths there account for Vite root `src`.

| Command | Result |
|---|---|
| `pnpm install --frozen-lockfile --ignore-scripts` | PASS; existing locked dependencies installed without lifecycle scripts/shared-hook changes. |
| `pnpm add -D --save-exact @vitest/coverage-v8@1.6.1 --ignore-scripts` | PASS; approved pinned dev-only provider. Existing peer/deprecation warnings remain; no runtime package upgrade was made. |
| `pnpm exec vitest run src/tests/linuxDoTopicTracking.spec.ts src/tests/linuxDoDrawerTracking.spec.ts src/tests/linuxDoMigration.spec.ts src/tests/refreshLinuxDoTopicList.spec.ts --pool=threads --maxWorkers=1 --minWorkers=1` | PASS; 172 tests in 4 files. |
| `CI=true pnpm exec vitest run --pool=threads --maxWorkers=1 --minWorkers=1` | PASS; 331 tests in 13 files; baseline was 290 in 11 files. |
| `timeout 45s pnpm exec esno /tmp/bewly-topic-view-relay.ljOq8R/review-repro/lifecycle-repro.ts` | PASS after fix round 1: 0/5 failed. The same main-owned jsdom/network-boundary script had 5/5 failures on the initial implementation. |
| `pnpm typecheck` | PASS. |
| Changed-file ESLint including source/test, dependency, current-task, and updated component-spec paths | PASS; A reran documentation lint after the spec/evidence update (`a-final-doc-lint.log`), with no task-scope errors. |
| `pnpm build` | PASS; A independently rebuilt the task-owned ignored Chromium `extension/`, after checking the existing generated target. |
| `git diff --check` | PASS. |
| `pnpm lint` | FAIL, unchanged baseline: 16 errors only in archived Trellis tasks and `.trellis/workspace/home`. These paths are outside the repair scope and were not fixed. |

An initial temporary Vitest command using an external root hung before any tests ran and was stopped. It is not evidence for a defect or a passing test. A isolated the verification into the successful jsdom/esno reproduction above; no custom deliverable runner or project configuration change was added.

## Independently measured coverage

| Metric | Whole source baseline | Whole source after | Changed tracking scope |
|---|---:|---:|---:|
| Statements | 13.35% | 16.84% | 99.27% |
| Branches | 67.62% | 71.06% | 90.72% |
| Functions | 54.95% | 57.30% | 97.14% |
| Lines | 13.35% | 16.84% | 99.27% |

- A asserted no whole-source percentage decrease and all four changed-scope thresholds >=80 against JSON summaries. The pre-existing low whole-repository coverage is not repaired or misrepresented as a scoped result.
- `linuxDoTopicTracking.ts`: statements 100%, branches 91.80%, functions 100%, lines 100%.
- `IframeDrawer.vue`: statements 98.03%, branches 86.20%, functions 87.50%, lines 98.03%.
- An early empty report caused by an incorrect repo-prefixed glob was discarded as invalid evidence; the valid baseline has 24,131 source lines and is preserved outside B's write scope.

## Security and live-verification boundary

- A's focused security review covered actual/expected document and origin checks, same-origin browser credentials, redirect refusal, response/error classification, single-dispatch behavior, bounded complete-body handling, cancellation/stale results, and no new credential logging/storage/permissions. No new Critical issue was identified in this scope. A did not run a whole-dependency vulnerability audit.
- Real-browser/E2E and an actual personal-counter increment were **NOT VERIFIED by A**. There is no Linux browser launcher or `chromium-cli` on PATH; Windows interop returns `Exec format error`. A safe isolated `about:blank` Chrome MCP probe also failed: the configured CDP endpoint refused connection. No private profile, credential value, login, or Cloudflare challenge was inspected or bypassed. Superseded on 2026-10-28 by the user's own external tester, reported below.
- Do not equate mocked component integration, a successful build, or a positive tracking header with a live increase in `topics_entered`. Acceptance still needs a freshly loaded extension, authenticated user, genuinely unvisited topic, and allowance for server processing/display caching.

## Live browser acceptance (2026-10-28, external tester)

The user ran the acceptance flow in their own Chrome session against the built `extension/` from this worktree (`BewlyLinuxDo v0.3.4`, enabled) and reported the results below. A did not perform this test, did not see the browser session, and did not read or copy cookies, tokens, or credentials.

| Check | Result |
|---|---|
| Freshly built extension loaded | Pass (`BewlyLinuxDo v0.3.4`, WSL build path) |
| Counter before visit | `2,502` (displayed `2.5k`) |
| First genuinely unvisited topic | Exactly one `GET /t/3085205.json?track_visit=true`, HTTP 200 |
| Request headers | `Discourse-Track-View: true`; `Discourse-Track-View-Topic-Id: 3085205` |
| Response signal | `x-discourse-trackview: 1` |
| Drawer diagnostic attribute | `idle → pending → accepted` |
| Topic body rendered | Title and body visible in the drawer |
| Read state after visit | `last_read_post_number: 3`, `unseen: false` on a second multi-post topic |
| Reopening the same topic | One more request, same 200/tracking classification; distinct-count effect not observable |
| Escape close / new tab / scrolling | All pass (`/latest` restored, separate tab opened, scroll `0 → 635`) |
| Profile count immediately after | Stayed `2,502`; last successful read `2026-10-28 12:21:42 +08:00`, then the tester's CDP session timed out |

### Why the displayed count can stay flat (source-backed, not observed)

- `app/models/topic_view_item.rb` increments `user_stats.topics_entered` synchronously inside the insert transaction when a new user/topic row is created; repeat views never insert again.
- `lib/middleware/request_tracker.rb` only enqueues `TopicsController.defer_topic_view` when the response is a browser page view, the topic id is present, and (for an authenticated cookie) a current user is resolved. The observed `x-discourse-trackview: 1` plus the read-state change show the request was classified and processed, not that a new `topic_views` row was inserted.
- `app/controllers/users_controller.rb#summary` serves `/u/<name>/summary.json` from `Discourse.cache.fetch(summary_cache_key(@user), expires_in: 1.hour)`, and `app/serializers/user_summary_serializer.rb` reads `topics_entered` from that cached payload. A profile refresh within the hour returns the pre-visit number even after a correct DB increment.
- Therefore the flat display is consistent with the documented 1-hour summary cache and does **not** by itself disprove `topics_entered`. Confirmation requires re-reading the summary after the cache expires (or comparing `topic_views`/`user_stats` directly); A did not run either, and no counter value is claimed as verified here.
- The tester's CDP session timed out before a post-cache read, so the delayed-update check remains open. The user accepted the result and asked to wrap up.

## Relay accounting

- B alias: `sonnet`; resolved model from final-result metadata only: `claude-sonnet-5-5`.
- Initial result: 69 turns; estimated cumulative cost USD 1.414924. Fix round 1: 23 turns; incremental estimate USD 0.5166664. Latest cumulative estimate: USD 1.9315904. One of two allowed fix rounds used.
- These are Claude Code estimates, not a provider invoice. No worker progress stream or transcript was used for code review; model metadata extraction selected only final `type=result` records.
- Independent reviewer alias `fable` resolved to `claude-opus-5-5[1M]`; final verdict **PASS**, 34 turns, estimated cost USD 3.5955672. A verified git status, history, all 19 snapshotted source/doc/generated-asset paths were unchanged by the reviewer. The resolved reviewer differs from approved model A.
- B + R estimates total USD 5.5271576, excluding the main session; do not add B's initial and latest cumulative costs together.
- Main-session model changes: transcript model metadata shows approved A `gpt-6.1-sol[1M]` produced the planning, dispatch, review, and verification turns; the session then observed `claude-opus-5-5[1M]` from 2026-10-28T03:10:34Z, returned to `gpt-6.1-sol[1M]` at 05:09:15Z, and recorded `deepseek-v4.1-flash-1017` at 05:43:21Z. The relay did not initiate these changes. The user then explicitly authorized wrap-up ("测试没有问题，收尾"), which covers the closeout actions recorded here. No further A review judgment was made after the recorded PASS; only documentation/evidence updates, commits, archive, merge, and cleanup were performed under that authorization.
- Closeout re-check after the model change: the four source/test files, component spec, dependency files, and built `extension/` assets still match the pre-review SHA256 snapshot (16 of 19 paths; only `prd.md`, `task.json`, and this file changed). The built content script contains the tracking request and is newer than the final source files. Documentation ESLint (0 errors; expected ignored-lockfile warning), `task.py validate`, `git diff --check`, and an untracked-file whitespace check pass.
- Three non-blocking suggestions were reported. A refreshed the stale task/doc status and added the B-reported initial RED evidence above. Two code/test follow-ups remain deliberately unfixed: strengthen close-button/unmount abort assertions (`src/tests/linuxDoDrawerTracking.spec.ts:160`) and reuse duplicated cleanup helpers (`src/sites/linuxDoTopicTracking.ts:83`, also `stop()`). No non-blocking-only implementation round was started, per the relay's stop rule.
- No blocking code-review finding remains. This is not a claim of live/backend acceptance or repository-wide lint/80% coverage compliance. R did not rerun commands and did not verify live E2E, the deployed Discourse version, or Firefox runtime.
- The review worker was stopped; the implement worker was already not running. Channel logs and the task worktree remain for audit. Before the wrap-up authorization, no commit, merge, push, release, archive, source/branch deletion, or worktree cleanup had been performed; only task-owned ignored build/report outputs were regenerated by the approved commands.
- Closeout under the user's wrap-up authorization: code and Trellis documentation were committed separately, the task was archived with a session journal entry, `main` was merged and pushed, and the task worktree/branch were removed. See the journal entry for the final commit hashes.
