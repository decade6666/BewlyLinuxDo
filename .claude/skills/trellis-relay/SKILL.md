---
name: trellis-relay
description: "在 Trellis 项目中执行中大型开发任务，或显式调用 /trellis-relay。中型任务交给一个实现者；大型任务先只读审查计划，用户批准后分工并行实现。主会话整合、审查和验收。"
---

# trellis-relay

The main session owns planning, integration, and acceptance. Implementers own code
inside their slice. The relay is useful when the work is big enough that one writer
loses the thread, or that an implement → review → fix cycle should run without the
main session editing every line.

## Tiers

The model judges the tier; these signals are guidance, not a checklist.

| Tier | Signals | Path |
|---|---|---|
| small | local change, roughly ≤30 min, no interface / stored data / security impact | Do it in the main session. A Trellis task is optional. This skill is not needed. |
| medium | several files, or touches an interface or stored data, roughly 30 min–2 h | Create a task with `prd.md` (goal + acceptance). When no user decision is open, dispatch one implementer. Review the diff once, accept. |
| large | cross-layer, migration, security boundary, several deliverables, >2 h or unknown | Task with `prd.md` (+ `design.md` / `implement.md` when useful), split into disjoint slices. Fresh read-only plan review before dispatch. The user approves the plan. One implementer per slice. Integrate, run full checks, review once, accept. |

## Configuration

Read `.trellis/config.yaml` yourself; there is no separate parser. Under `relay:`:

```yaml
relay:
  implement_model: sonnet      # Agent model alias: sonnet | opus | haiku | fable
  plan_review_model: fable
```

If the keys are absent, use the defaults above (`implement_model: sonnet`,
`plan_review_model: fable`). The accepted values are Agent model aliases
(`sonnet`, `opus`, `haiku`, `fable`).

Invocation override: `/trellis-relay impl=<alias> review=<alias>` sets the models
for this run. An explicit user choice in the request wins over `config.yaml`.

If a configured model is not available in this session, stop and ask the user which
model to use. Do not silently substitute a different one.

## Before dispatch

For medium and large tasks:

1. Create the task and write `prd.md`. Acceptance is what "done" means to the user.
2. For a large task, write `design.md` / `implement.md` when they help the
   implementers coordinate (shared contracts, ordering, risky files). Skip them when
   `prd.md` is enough; documentation is for decisions that are hard to reverse,
   surprising without context, and a real trade-off.
3. Ask the user only for decisions that are theirs — scope, behavior, risk,
   preference — with a recommendation. Investigate everything the repository can
   answer. Several questions can go in one message.
4. For planning-only requests, deliver the plan without starting implementation.
   For authorized medium tasks, run `task.py start` once decisions are resolved.

## Large tasks: plan review and approval

While the task is still in `planning`:

- Slice the work into disjoint units. Each slice names its exclusive files or
  resources. Assign shared integration files to exactly one writer.
- Dispatch a fresh `subagent_type: Plan` reviewer with `model: <plan_review_model>`.
  Start the prompt with `Active task: <task dir>`. Ask for gaps, dependencies,
  contract mismatches and ownership conflicts. Return findings in the response
  only, without writing files. If a read-only review is unavailable, stop and ask.
- Address the findings and show the user the slices, ownership, acceptance checks
  and models. Only after approval run `task.py start` to enter `in_progress`.

## Dispatch

Each implementer is a native background `Agent` call:

- `subagent_type: trellis-implement`
- `model: <implement_model>`
- The prompt starts with `Active task: <task dir>`, so the agent can read its own
  context (`prd.md`, then `design.md` / `implement.md` if present, then the
  relevant `.trellis/spec/**/index.md`).
- Name the slice's exclusive files. Say which files the agent must not touch.
- State that the agent runs only targeted tests for its slice. Do not run a full
  build, install, or clean in a shared worktree — those collide when slices run
  concurrently. The main session runs the full build and test at integration.
- Ask for a compact report: files changed, tests run and their result, open
  questions. Do not commit.

Slices that are dependency-ready can run concurrently, up to the number the plan
approved. A slice that depends on another waits until that slice returns and the
main session has checked its output against the agreed contract.

## Integration and acceptance

When a slice returns, treat its writes as done but not accepted. When every
approved slice has returned:

1. Run the full build and test suite in the main session. A shared worktree means
   slice-local green tests are not enough.
2. If a slice's work is wrong or conflicts with another slice, fix it in the main
   session or dispatch a follow-up implementer for that area — never reassign a
   slice's files to a second writer while the first may still be running.
3. Review the actual diff against `prd.md` and the specs. Recheck affected tests
   after any fix and report unresolved failures or missing evidence.
4. Accept only when the agreed criteria are met.

Track progress in `implement.md` if present, otherwise in `prd.md`.

## Stop and ask

Stop and ask the user when:

- a model named in `config.yaml` or the invocation is not available;
- two slices turn out to need the same file and ownership is unclear;
- the plan needs to change materially after approval (scope, acceptance, or a new
  slice).

## Boundaries

Commits, pushes, merges, branch deletion, destructive file operations, and
publishing happen only on an explicit user request. The relay never grants them.
