# Change Local Hooks

Hooks are the automation layer that connects Claude Code to Trellis. When the user wants to change "when context is injected" or "which files are read before an agent starts," hooks are the edit point.

## Read These Files First

1. `.claude/settings.json`
2. The `.claude/hooks/` directory
3. `.trellis/scripts/common/active_task.py`
4. `.trellis/scripts/common/session_context.py`
5. `.trellis/workflow.md`

## Common Hook Types

| Hook | Purpose |
| --- | --- |
| session-start | Injects a compact Trellis overview when a session starts, clears, or compacts. |

## Modification Steps

1. Find the hook registration in `.claude/settings.json`.
2. Confirm the registered script path exists.
3. Read the hook script and identify inputs, outputs, and the `.trellis/scripts/` it calls.
4. Modify hook behavior.
5. If the hook depends on workflow content, synchronize `.trellis/workflow.md`.

## Example: Change New-Session Injection Content

First find the session-start hook:

```text
.claude/settings.json
.claude/hooks/session-start.py
```

If the hook ultimately calls `.trellis/scripts/get_context.py` or `session_context.py`, editing the local script is usually more robust than hard-coding content in the hook.

## Example: Agent Did Not Read Specs

First confirm the task exists and the active pointer is correct:

```bash
python3 ./.trellis/scripts/task.py current --source
```

The `trellis-implement` agent loads its own context from the task directory. If it skipped a spec, check the read steps in `.claude/agents/trellis-implement.md` and whether the dispatch prompt named the right task path.

## Notes

- Settings handle registration, hook scripts handle behavior; inspect both together.
- Hooks should read project-local `.trellis/`; they should not depend on Trellis upstream source paths.
- Hook failures should produce visible errors so AI does not silently lose context.
