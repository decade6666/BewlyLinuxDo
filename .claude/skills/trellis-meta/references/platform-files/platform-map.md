# Platform File Map

Trellis ships for Claude Code. `trellis init` writes `.claude/` plus the shared `.trellis/` runtime.

## Matrix

| Area | Path |
| --- | --- |
| Main directory | `.claude/` |
| Skill directory | `.claude/skills/` |
| Agent directory | `.claude/agents/` |
| Hooks | `.claude/hooks/` + `.claude/settings.json` |
| Commands | `.claude/commands/trellis/` |

## Capability Groups

### Trellis Sub-Agent Support

Claude Code has `trellis-research` and `trellis-implement` agent files under `.claude/agents/`. Both load their own context from the task directory.

### Main-Session Workflow

Small work runs inline in the main session, guided by `.trellis/workflow.md` and the skills. Medium and large work dispatches `trellis-implement` (see the `trellis-relay` skill).

## Decision Rules When Modifying Files

1. User wants project rules: prefer `.trellis/spec/` or a project-local skill.
2. User wants Trellis behavior: edit `.trellis/workflow.md` plus the relevant `.claude/` hooks/agents/skills/commands.
3. If `.trellis/workflow.md` changes, check whether `.claude/` entry points still describe the same flow.

## When Paths Differ

User projects may already be customized. If this table disagrees with local files, use the actual settings/config in the user project as authoritative:

- Check the hook that `.claude/settings.json` registers.
- Check the script a command points to.
- Judge behavior by the read rules currently written in the agent file.

Do not delete a custom file just because it is not listed in this path table.
