# Change Local Workflow

When the user wants to change Trellis phases, next-action hints, whether to create tasks, whether to use sub-agents, or when to check/wrap up, edit `.trellis/workflow.md` first.

## Read These Files First

1. `.trellis/workflow.md`
2. `.claude/` entry files (skills, commands, agents)
3. The current task's `task.json` and `prd.md`

## Common Needs And Edit Points

| Need | Edit point |
| --- | --- |
| Change phase names or phase order | `Phase Index` and the corresponding Phase sections. |
| Change whether to create a task when there is no task | Phase Index routing for a request with no task. |
| Change the next step during planning | Phase 1. |
| Change whether an agent is required during in_progress | Phase 2. |
| Change wrap-up after completion | Phase 3. |
| Change which skill a user intent triggers | `Skill Routing` table. |

## Modification Steps

1. Find the relevant section in `.trellis/workflow.md`.
2. When changing rules, keep explicit trigger conditions and next actions.
3. If adding or renaming a skill/agent, synchronize the corresponding files in `.claude/`.
4. Make the AI reread `.trellis/workflow.md`; do not keep using rules from the old conversation.

## Example: Relax Task Creation Requirements

To change when task creation can be skipped, edit the routing table in the Phase Index. A one-reply explanation that changes no files and needs no research does not need a task.

If the formal Phase 1 flow also needs to change, synchronize the Phase 1 section.

## `/trellis:continue` Route Table

`/trellis:continue` resumes a task by deciding what to do next. The decision combines `task.json.status` with the presence of artifacts inside the task directory. The mapping is fixed in the command itself; forks that add custom statuses must extend both this table and the command.

| `status` | Artifact state | Resume at |
| --- | --- | --- |
| `planning` | `prd.md` missing | Phase 1.1 (load `trellis-brainstorm`) |
| `planning` | `prd.md` complete | show plan summary, then `task.py start` |
| `in_progress` | no implementation yet | Phase 2.1 (`trellis-implement`) |
| `in_progress` | implementation done | run the `trellis-check` checklist |
| `in_progress` | review passed | Phase 3.3 (spec update) → 3.4 (commit) |
| `completed` | task is still in the active tree | `/trellis:finish-work` to archive |

When you add a custom status, extend this table and edit `.claude/commands/trellis/continue.md` to add a row that decides where to resume from.

## Notes

`.trellis/workflow.md` is the local project workflow, not an immutable template. The user can adapt it to team habits. After editing it, `.claude/` entry files may still contain old descriptions, so inspect them too.
