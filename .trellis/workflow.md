# Development Workflow

Trellis adds three things to a repository: task records under `.trellis/tasks/`, specs under `.trellis/spec/`, and a session journal under `.trellis/workspace/`. This file describes how work moves through them. Step bodies load on demand, so the text here stays short.

## Phase Index

Trellis holds task records, specs, and session memory. Pick a tier by impact and uncertainty. Step detail: `python3 ./.trellis/scripts/get_context.py --mode phase --step <X.Y>`.

| Tier | Signals | Flow |
|---|---|---|
| small | local change, roughly ≤30 min, no interface / stored-data / security impact | do it in the main session; a task is optional |
| medium | several files, or an interface or stored-data change, roughly 30 min–2 h | task with `prd.md`; one implementer; the main session reviews the diff once |
| large | cross-layer, migration, security boundary, several deliverables, >2 h or unclear | task with `prd.md` (+ `design.md` / `implement.md`); disjoint slices; read-only plan review; user approval; concurrent implementers; one review |

Phases run Plan (1) → Execute (2) → Finish (3). Lifecycle: `task.py create` → `task.py start` (`in_progress`) → `task.py archive`. Parent tasks group independently verifiable children; child ordering lives in the child's `prd.md`. The `trellis-relay` skill runs the medium and large flows.

### Active Task Routing

- Planning or unclear requirements → `trellis-brainstorm`.
- Implementing or checking an active task → `trellis-implement` agent, `trellis-check` skill.
- Repeated debugging → `trellis-break-loop`; spec edits → `trellis-update-spec`.
- Medium or large execution → `trellis-relay`.

Commit, push, merge, branch deletion, destructive file operations, and publishing each happen only on an explicit user request.

## Phase 1: Plan

Goal: know what to build, why, and how you will know it is done.

#### 1.1 Understand the request and write `prd.md`

Investigate before asking. Read the code, specs, and tests the request touches. Ask the user only for decisions that are theirs — scope, behavior, risk, preference — with a recommendation, as many as needed in one message.

Create a task when the work is medium or large, or when the user asks for one:

```bash
python3 ./.trellis/scripts/task.py create "<title>" --description "<one-line summary>"
```

Optionally pass `--slug <name>` without a date prefix or `--parent <parent-dir>` for a child task.

Write `prd.md` with the goal, constraints, and acceptance criteria. Add `design.md` for non-obvious contracts or trade-offs and `implement.md` when ordering, validation or rollback needs a separate checklist.

When one request holds several independently verifiable deliverables, create a parent task plus one child per deliverable. The parent holds the shared requirements and the final integration check; children hold the work. Ordering between children belongs in the child's `prd.md`, not in tree position.

#### 1.2 Research when the answer is not in the repo

Write findings to `{TASK_DIR}/research/` — API notes, version constraints, the spec paths you found. Files survive compaction; chat does not. Use the `trellis-research` agent for focused questions, or research inline.

#### 1.3 Activate the task

```bash
python3 ./.trellis/scripts/task.py start <task-dir>
```

This sets `task.json.status` to `in_progress`. For large tasks, first use `trellis-relay` for a fresh read-only plan review, address the findings, and get the user's approval before running `task.py start`.

## Phase 2: Execute

Goal: turn the plan into changes that pass the project's own checks.

#### 2.1 Implement

Medium task with no open user decision: dispatch one implementer.

- Agent type `trellis-implement`; model from `.trellis/config.yaml` `relay.implement_model` (default `sonnet`). The `trellis-relay` skill reads the config and handles the `/trellis-relay impl=<alias> review=<alias>` override.
- Prompt: start with `Active task: <task dir>`, name the files or slice the agent owns, and say it is already the `trellis-implement` agent, so it implements directly instead of dispatching another agent.
- Context: the agent reads `prd.md`, then `design.md` / `implement.md` if present, then the relevant `.trellis/spec/**/index.md`. It runs targeted lint and tests for its own scope; the main session runs the full build and test suite at integration.

Large task: split the work into disjoint slices and run one implementer per slice. The main session owns shared and integration files. A slice that depends on another waits for it to return before it starts.

Small task: implement in the main session, with no task or a task that has only `prd.md`.

#### 2.2 Review the result once

Review the actual diff against the request and the relevant specs. For each changed area, read the quality check in its spec index, then run the project's lint, typecheck, and tests. Fix what the review finds.

One review over the whole change is enough. Repeated per-chunk review rounds add cost without improving the result.

If the same issue was fixed more than once, `trellis-break-loop` helps classify the root cause before you continue.

## Phase 3: Finish

Goal: leave the repository and its specs better than they started.

#### 3.3 Spec update when something durable was learned

Use the `trellis-update-spec` skill and update `.trellis/spec/` when the task produced knowledge that would be expensive to rediscover: a new pattern or convention, a pitfall, an interface or compatibility rule, or a decision that is hard to reverse and surprising without context.

Otherwise skip it. A local surprise is usually better as a `Why:` comment next to the code than as a new document.

#### 3.4 Commit when the user asks

Only commit on an explicit request. Then inspect `git status --porcelain`, learn the message style from `git log --oneline -5`, group the changes you made into logical commits (one per coherent change, not one per file), present the plan once, and commit each batch after the user agrees.

Do not amend, push, or merge as part of this step. Changes you did not make this session stay out unless the user includes them.

#### 3.5 Wrap up

`/trellis:finish-work` (backed by `task.py archive <task-dir> --no-commit`) archives the task and records the session journal without committing. It expects a clean tree, so run 3.4 first when the user wants the work committed.

## Customizing Trellis (for forks)

This file is the workflow. The scripts only parse it, so changing behavior means editing text and headings here.

- A step is a `#### N.M Title` heading under a `## Phase N: <Name>` section. `get_context.py --mode phase --step N.M` returns that heading and its body, ending at the next heading or the next `---` line. Keep those boundary lines where a step should end.
- `## Phase Index` is what SessionStart injects every session: keep it self-sufficient and short. Everything after `## Phase 1: Plan` loads on demand.
- Task lifecycle hooks are shell commands in `.trellis/config.yaml` under `hooks.after_create`, `after_start`, `after_finish`, and `after_archive`; each receives `TASK_JSON_PATH`. `after_finish` only clears the active-task pointer; use `after_archive` for "task is done" notifications.
- Skills under `.claude/skills/` and commands under `.claude/commands/` are separate files; this document only points at them.
