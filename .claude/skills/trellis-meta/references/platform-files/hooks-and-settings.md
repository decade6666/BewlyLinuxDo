# Hooks And Settings

`.claude/settings.json` is the entry layer that connects Claude Code to Trellis. It decides which scripts run for which events.

## Settings Responsibilities

`.claude/settings.json` registers:

- the SessionStart hook: injects a compact Trellis overview when a session starts, clears, or compacts.

That is the only hook Trellis installs by default.

## Hook Script Types

| Script | Purpose |
| --- | --- |
| `session-start.py` | Builds the session-start context from `.trellis/` state. |

## Local Change Scenarios

| User need | Edit location |
| --- | --- |
| AI should see more/less context in a new session | `.claude/hooks/session-start.py` or `.trellis/scripts/common/session_context.py`. |
| Sub-agent cannot read PRD/spec | The read steps in `.claude/agents/trellis-implement.md`. |
| `task.py current` in shell has no active task | Session identity propagation in `.trellis/scripts/common/active_task.py`. |
| Disable the automatic session-start injection | Remove the hook entry from `.claude/settings.json`. |

## Modification Principles

1. **Settings wire things up; hooks define behavior**. If only the hook changes, Claude Code may never call it. If only settings change, behavior may not change.
2. **Hooks read local `.trellis/`, not upstream source**. `.trellis/scripts/` and `.trellis/workflow.md` in the user project are the default targets.
3. **Errors must be visible**. Hook failures should tell the user what was not injected instead of silently leaving the AI without context.

## Troubleshooting Path

If the user says "AI did not read Trellis state":

1. Check whether `.claude/settings.json` registers the hook.
2. Check whether the hook file exists.
3. Manually run the `.trellis/scripts/get_context.py` or `task.py current --source` command that the hook depends on.
4. Check whether active task state exists in `.trellis/.runtime/sessions/`.
