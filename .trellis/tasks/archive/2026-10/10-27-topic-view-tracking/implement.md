# Implementation plan: personal topic-view fallback relay

Status: approved by the user on 2026-10-28, including the testing-only coverage dependency. Task is in progress; complete A-only preparation before dispatch.

## Ownership and exact write scope

Model A owns planning, environment preparation, review, git history, and final acceptance. Model B is the only production-code writer.

B may create or modify **only**:

1. `src/sites/linuxDoTopicTracking.ts` (new)
2. `src/components/IframeDrawer.vue` (existing)
3. `src/tests/linuxDoTopicTracking.spec.ts` (new)
4. `src/tests/linuxDoDrawerTracking.spec.ts` (new)

Commands may generate task-owned ignored files only under `node_modules/.vite/**`, `node_modules/.vitest/**`, `node_modules/.cache/topic-view-tracking-*/**`, and `extension/**`. Before `pnpm build`, check that there are no pre-existing non-task artifacts affected by its existing clear step. Do not create ZIPs, Firefox outputs, source declarations, or custom script runners.

Everything else is read-only for B, including the task directory, `.trellis/`, `.context/`, `package.json`, `pnpm-lock.yaml`, existing tests, `App.vue`, `linuxDo.ts`, manifest/configuration, shared Git hooks, and the original worktree. Do not install dependencies, commit, push, merge, delete unrelated files, change requirements, or write outside this worktree. List doubts as Open Questions rather than choosing new product behavior.

## Ordered board

### 0. A-only preparation after fresh approval

- [ ] Reconfirm the task worktree/branch and preserve the original `main` worktree's changes.
- [ ] Load phase 1.3/1.4 and `trellis-before-dev`; validate the curated manifests and reviewed planning artifacts, then run `task.py start` once.
- [ ] Install the existing locked dependencies, with lifecycle scripts disabled to avoid changing shared Git hooks:

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm add -D --save-exact @vitest/coverage-v8@1.6.1 --ignore-scripts
```

The second command is authorized only by explicit approval of this plan. It changes only the dev dependency and lockfile; no runtime dependencies or scripts may change. If a skipped dependency lifecycle is required, report the concrete failure and obtain approval before running it.

- [ ] Run baseline tests, typecheck, lint, and the comparable whole-source coverage command below before B changes production code. Record pre-existing failures/coverage deficits; do not call them new regressions or broaden the task silently.
- [ ] Record `git rev-parse HEAD`, pre-dispatch `git status --porcelain`, and A's dependency-only diff. Create the relay channel and send the brief through a temporary file outside the repository, using the approved task path and `TRELLIS_HOOKS=0`.

### 1. B: behavior-first RED

- [ ] Mount the original `IframeDrawer.vue` using Vue's existing runtime. Supply a same-origin expected-topic document with native title/body, then dispatch an actual iframe load event and wait for queued work.
- [ ] Assert that the native-equivalent explicit browser-view GET occurs. Run this regression alone and record its failure because no tracking request occurs. An import error, missing dependency, inaccessible fixture, or broken mount is not an acceptable symptom reproduction.
- [ ] Add helper-level cases for request headers/URL, delayed content, invalid origins/topics/documents, hidden tabs, duplicate loads, errors/timeouts, result classification, retry on a later real open, and teardown. Mock fetch/browser boundaries, not the tracker or the component under test.

### 2. B: minimal GREEN

- [ ] Implement the component-owned tracker API and contracts in `design.md`, reusing current URL normalization without editing it.
- [ ] Require the requested topic's actual native content before sending; bound readiness to 10 seconds and fetch to 8 seconds. Use one GET with explicit view headers, browser credentials, no unsafe redirects, and no `/pageview` or post-timing replay.
- [ ] Deduplicate in-flight/accepted document-topic work without a persistent TTL cache. Keep accepted request classification distinct from confirmed personal credit.
- [ ] Integrate only into iframe load/release/unmount. Expose a non-sensitive `data-bewly-topic-tracking` status; keep existing controls, chrome injection, sandbox, `/1`, and history contracts unchanged.
- [ ] Make cleanup idempotent. Abort/clear observers, listeners, timers, and stale callbacks on close, navigation, replacement, and unmount.

### 3. B: improve and verify

- [ ] Run the narrow helper/component/regression command, then all required commands below. Fix incrementally within scope.
- [ ] Demonstrate at least 80% statements, branches, functions, and lines for the changed tracking/helper and component scope. Run the same whole-source report as baseline and require no decrease. Report pre-existing global coverage below 80% explicitly rather than claiming a scoped result is global.
- [ ] Do not modify a correct test to accommodate an implementation defect. On the third unresolved failure, isolate/reproduce/instrument and return the blocker rather than repeating fixes.
- [ ] Return the English report below, at most 25 lines, with no diffs/full logs.

### 4. A: acceptance, security, and independent review

- [ ] Compare status to the pre-dispatch snapshot and require `git log <base>..HEAD` to be empty. Scope/history violations block acceptance; do not revert without authorization.
- [ ] Inspect the actual diff and every new file against the PRD, design, and `trellis-check` checklist. Re-run every required verification command independently; do not substitute B's claims for evidence.
- [ ] Perform a security pass: expected/actual document identity, same-origin credentials, redirect refusal, malformed input/JSON handling, no credential/private-data logging, no storage/history/permission expansion, and cleanup safety.
- [ ] Attempt the built-extension browser flow described below. Record exact blockers and distinguish mocked integration from live E2E/backend verification.
- [ ] With no blocking A findings, snapshot relevant files and run one read-only `fable` review through the relay channel, with hooks disabled. Record alias, resolved model, verdict, and cost. Verify the reviewer changed neither file snapshots nor git status.
- [ ] Send blocking findings to B, with at most two fix rounds and snapshots of untracked files before each. A does not fix production code inline under this relay plan. Non-blocking findings join a round only if a blocking round is already needed.
- [ ] Close the implement/review workers while preserving channel audit logs. Record B's actual resolved model, rounds, and cumulative final `done.total_cost_usd` estimate; do not sum cumulative values or equate gateway estimates with provider billing.
- [ ] Continue finish/spec documentation separately as required. No commit, merge, push, deletion, or release without the applicable explicit authorization.

## Verification commands

Run from `/home/decade/BewlyLinuxDo-worktrees/fix-topic-view-tracking`. `vite.config.ts:18` configures Vitest's root as `src`, so coverage include patterns below are relative to `src`, while report directories use `$PWD` to stay under the worktree's root `node_modules`. The initial repo-prefixed include produced an empty report and is not a valid baseline.

### RED and narrow GREEN

```bash
pnpm exec vitest run src/tests/linuxDoDrawerTracking.spec.ts --pool=threads --maxWorkers=1 --minWorkers=1
pnpm exec vitest run src/tests/linuxDoTopicTracking.spec.ts src/tests/linuxDoDrawerTracking.spec.ts src/tests/linuxDoMigration.spec.ts src/tests/refreshLinuxDoTopicList.spec.ts --pool=threads --maxWorkers=1 --minWorkers=1
```

### Required existing gates

```bash
CI=true pnpm exec vitest run --pool=threads --maxWorkers=1 --minWorkers=1
pnpm typecheck
pnpm lint
pnpm build
git diff --check
git status --short --untracked-files=all
```

The baseline phase runs existing tests/types/lint before the new regression exists; the intentionally failing RED is recorded separately. Build only Chromium output as already configured.

### Comparable whole-source coverage

Before dispatch (A):

```bash
pnpm exec vitest run --pool=threads --maxWorkers=1 --minWorkers=1 --coverage.enabled --coverage.provider=v8 --coverage.all --coverage.include='**/*.{ts,vue}' --coverage.reporter=text --coverage.reporter=json-summary --coverage.reportsDirectory="$PWD/node_modules/.cache/topic-view-tracking-baseline"
```

After implementation (B and independently A):

```bash
pnpm exec vitest run --pool=threads --maxWorkers=1 --minWorkers=1 --coverage.enabled --coverage.provider=v8 --coverage.all --coverage.include='**/*.{ts,vue}' --coverage.reporter=text --coverage.reporter=json-summary --coverage.reportsDirectory="$PWD/node_modules/.cache/topic-view-tracking-after"
```

Compare all four percentage fields of `total` in the two `coverage-summary.json` files. No decrease is allowed; report the actual whole-source baseline and result, including a pre-existing sub-80% result. Do not silently add unrelated tests/refactors to repair the project's legacy coverage.

### Changed-scope 80% gate

```bash
pnpm exec vitest run --pool=threads --maxWorkers=1 --minWorkers=1 --coverage.enabled --coverage.provider=v8 --coverage.all --coverage.include=sites/linuxDoTopicTracking.ts --coverage.include=components/IframeDrawer.vue --coverage.reporter=text --coverage.reporter=json-summary --coverage.reportsDirectory="$PWD/node_modules/.cache/topic-view-tracking-scope" --coverage.thresholds.statements=80 --coverage.thresholds.branches=80 --coverage.thresholds.functions=80 --coverage.thresholds.lines=80
```

If a flag behaves differently in pinned Vitest 1.6.1, verify that version's CLI/help and report the exact adjustment; never replace a failing gate with a passing but narrower command without A's review. Do not auto-install another tool or edit config to suppress failures.

## Real-browser/E2E acceptance (A)

1. Use a dedicated browser that actually loads the freshly built `extension/`. The default extension-less MCP browser is not valid evidence. Do not inspect credentials or reuse unknown private profiles.
2. After user-controlled login/Cloudflare if needed, observe only the relevant personal statistic. Open one genuinely unvisited topic through the drawer and confirm native title/body plus one intended tracking request, not a challenge document.
3. Inspect method, same-origin URL, tracking headers, result status, and eventual personal count change, allowing server processing/display refresh. A tracking header alone does not pass this step.
4. Reopen the same topic: it must not be reported as another new distinct topic. Exercise close/Escape/new-tab/history/list scroll and confirm cleanup/no late request loops.
5. If the browser, extension loading, authentication, or network blocks a step, report it as not run/blocked. Mocked component tests and a successful build do not establish a live counter fix.

## B report format

```text
## Files Modified
- <path> - <one line>
## Verification Results
- <command> -> pass|fail - <one line, include RED/GREEN and coverage distinction>
## Open Questions
- <omit this section if none>
```

All closed product choices are in `prd.md` / `design.md`. Additional dependencies, global interceptors, extra endpoints, broader navigation handling, backend counter changes, and new visible UI require A/user review rather than implementer discretion.
