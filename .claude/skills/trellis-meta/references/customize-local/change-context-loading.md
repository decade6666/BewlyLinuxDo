# Change Local Context Loading

Context loading determines when AI reads workflow, task, spec, research, workspace, and git status. Read this page when the user says "AI does not know the current task," "the agent did not read specs," or "there is too much/too little context."

## Read These Files First

1. `.trellis/workflow.md`
2. `.trellis/scripts/get_context.py`
3. `.trellis/scripts/common/session_context.py`
4. `.trellis/scripts/common/active_task.py`
5. `.claude/hooks/session-start.py` and `.claude/agents/trellis-implement.md`
6. The current task's `prd.md`, `design.md`, `implement.md`

## Context Sources

| Source | Purpose |
| --- | --- |
| `.trellis/workflow.md` | Workflow and next-action hints. |
| `.trellis/tasks/<task>/prd.md` | Current task requirements. |
| `.trellis/tasks/<task>/design.md` | Larger task technical design. |
| `.trellis/tasks/<task>/implement.md` | Larger task execution plan. |
| `.trellis/spec/` | Project specs. |
| `.trellis/workspace/` | Session records. |
| git status | Current working tree changes. |

## Common Needs And Edit Points

| Need | Edit point |
| --- | --- |
| Inject more/less information in new sessions | `session_context.py` or `.claude/hooks/session-start.py`. |
| Agent did not read specs | The read steps in `.claude/agents/trellis-implement.md`. |
| Active task is lost | `active_task.py` and Claude Code session identity propagation. |

## Change Session Context

If the user wants every new session to see more project state, edit:

- `.trellis/scripts/common/session_context.py`
- `.claude/hooks/session-start.py`

Context cannot grow without bound. Prefer injecting indexes and paths so the AI can read detailed files on demand.

## Change Sub-Agent Context

`trellis-implement` loads its own context. Make sure it ultimately reads:

1. `prd.md`
2. `design.md` if present
3. `implement.md` if present
4. the relevant spec index

## Troubleshooting Order

```bash
python3 ./.trellis/scripts/task.py current --source
python3 ./.trellis/scripts/get_context.py --mode packages
```

Confirm the task and active pointer are correct before editing hooks or agents.
