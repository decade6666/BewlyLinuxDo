# Agents

Trellis agent files define specialized roles. Common Trellis agents in a user project are:

- `trellis-research`
- `trellis-implement`

Channel-runtime workers (`check`, `implement`) live separately under `.trellis/agents/`.

## Agent Responsibilities

| Agent | Responsibility |
| --- | --- |
| `trellis-research` | Investigate the question and write findings into the current task's `research/`. |
| `trellis-implement` | Implement against `prd.md`, optional `design.md` / `implement.md`, and the relevant spec index. |

Agent files should not become generic chat prompts. They should define input sources, write boundaries, whether code may be changed, and how results are reported.

## Paths

| Agent | Path |
| --- | --- |
| Research | `.claude/agents/trellis-research.md` |
| Implement (main-session dispatch) | `.claude/agents/trellis-implement.md` |
| Channel runtime implement | `.trellis/agents/implement.md` |
| Channel runtime check | `.trellis/agents/check.md` |

## Context Loading

Agents load their own context. Nothing is injected into a sub-agent prompt. The dispatch prompt starts with `Active task: <task dir>`; the agent then reads, in order:

1. `prd.md`
2. `design.md` if present
3. `implement.md` if present
4. the relevant `.trellis/spec/<package>/<layer>/index.md`

## Local Change Scenarios

| User need | Edit location |
| --- | --- |
| Implement agent must follow extra restrictions | `.claude/agents/trellis-implement.md`. |
| Research agent must output a fixed format | `.claude/agents/trellis-research.md`. |
| Agent cannot read task context | The read steps in the agent file and the dispatch prompt. |
| Add a project-specific agent | `.claude/agents/<name>.md` plus a workflow/command/skill entry point. |

## Modification Principles

1. **Keep responsibilities single-purpose**. Do not mix research and implementation into one agent.
2. **Specify the read order**. Agents start from the task directory, then `prd.md`, `design.md` if present, `implement.md` if present, and the relevant spec index.
3. **Specify write boundaries**. Research writes `research/`; the implement agent stays within the files its dispatch prompt names.
4. **Editing `.claude/agents/trellis-implement.md` does not change channel-runtime worker behavior** — channel workers load `.trellis/agents/<name>.md`.

## Do Not Default To Editing Upstream Templates

Local AI should default to modifying agent files inside the user project. Discuss upstream template source only when the user explicitly wants to contribute the change back to Trellis.
