# Change Local Agents

When the user wants to change `trellis-research` or `trellis-implement` behavior, edit the agent file in `.claude/agents/`. Channel-runtime workers are separate (`.trellis/agents/`).

## Read These Files First

1. `.claude/agents/`
2. `.trellis/workflow.md` Phase 2 / research routing
3. Current task `prd.md`
4. The relevant `.trellis/spec/<package>/<layer>/index.md`

## Paths

| Agent | Path |
| --- | --- |
| Implement (main-session dispatch) | `.claude/agents/trellis-implement.md` |
| Research | `.claude/agents/trellis-research.md` |
| Channel runtime implement | `.trellis/agents/implement.md` |
| Channel runtime check | `.trellis/agents/check.md` |

Editing a `.claude/agents/` file does not change channel-runtime worker behavior, and vice versa.

## Common Needs

| Need | Which agent to edit |
| --- | --- |
| Research must write files, not only reply in chat | `trellis-research` |
| Certain local specs must be read before implementation | `trellis-implement` read steps |
| Agent must not modify certain directories | The corresponding agent's write boundary instructions |
| Agent output format must be fixed | The corresponding agent's report instructions |

## Modification Principles

1. **Preserve role boundaries**: research investigates and persists; implement writes code.
2. **Do not hard-code project specs into agents**: long-term specs belong in `.trellis/spec/`; agents read them.
3. **Keep the read order**: `prd.md` -> `design.md` if present -> `implement.md` if present -> relevant spec index.
4. **Make write boundaries explicit**: which files may be written and which may not.

## The Self-Loading Model

`trellis-implement` reads its own context from the task directory; nothing is injected. Its dispatch prompt starts with `Active task: <task dir>`. If you change the read steps, keep that path usable and keep the agent able to locate `prd.md` and the relevant spec index.
