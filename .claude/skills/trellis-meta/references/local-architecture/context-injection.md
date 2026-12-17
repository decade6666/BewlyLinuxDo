# Local Context Injection System

Trellis helps the AI read the right files at the right time instead of relying on model memory. In a user project, this happens through `.trellis/` scripts, the `.claude/` SessionStart hook, and the agents that load their own context.

## Context Types

| Type | Source | Purpose |
| --- | --- | --- |
| session context | `.trellis/scripts/get_context.py` | Current developer, git status, active task, active tasks, journal, packages. |
| workflow context | `.trellis/workflow.md` | Current Trellis flow and next action. |
| spec context | `.trellis/spec/` | Specs that must be followed during implementation. |
| task context | `.trellis/tasks/<task>/prd.md`, `design.md`, `implement.md`, `research/` | Current task requirements, design, execution plan, and research. |

## session-start

Claude Code runs a SessionStart hook on startup, clear, and compact. It injects a compact Trellis overview:

- workflow summary.
- current task and status.
- active tasks.
- spec index paths.
- developer identity and git status.

If the AI does not know the current task in a new session, first check whether `.claude/settings.json` still registers the session-start hook and whether the script it points to exists.

## sub-agent context

`trellis-implement` and `trellis-research` load their own context. Nothing is pushed into their prompt. The dispatch prompt starts with `Active task: <task dir>`; the agent then reads, in this order:

1. `<task dir>/prd.md`
2. `<task dir>/design.md` if present
3. `<task dir>/implement.md` if present
4. the relevant `.trellis/spec/<package>/<layer>/index.md`

This keeps the flow simple: one loading rule, no per-turn hook, no separate manifest.

## Active Task And Context Key

Active task state lives in `.trellis/.runtime/sessions/` and is isolated per session. Hooks and scripts resolve the context key from session events, environment variables, transcript paths, or `TRELLIS_CONTEXT_ID`.

If shell commands cannot see the same context key, `task.py current --source` may report no active task. In that case, check whether Claude Code passes session identity into the shell instead of hand-writing a global current-task file.

## Local Customization Points

| Need | Edit location |
| --- | --- |
| Change session-start injected content | `.claude/hooks/session-start.py`. |
| Change how agents load context | `.claude/agents/trellis-implement.md` and `trellis-research.md`. |
| Change active task resolution | `.trellis/scripts/common/active_task.py`. |

When modifying context loading, verify two things: new sessions can see the correct task, and the implement agent can find the task artifacts and specs named in its dispatch prompt.
