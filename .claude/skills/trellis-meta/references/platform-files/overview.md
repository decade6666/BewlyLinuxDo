# Platform Files Overview

Trellis connects the local architecture to Claude Code. `.trellis/` stores the shared runtime; `.claude/` stores the adapter files that define how Claude Code enters Trellis.

When a local AI modifies Trellis, it should distinguish two file categories first:

- **Shared files**: `.trellis/workflow.md`, `.trellis/tasks/`, `.trellis/spec/`, `.trellis/scripts/`.
- **Platform files**: `.claude/` (settings, hooks, agents, skills, commands).

Platform files do not store business state. They let Claude Code read Trellis state, call Trellis scripts, and load Trellis skills/agents/hooks.

## Platform File Categories

| Category | Path | Purpose |
| --- | --- | --- |
| settings | `.claude/settings.json` | Registers hooks and Claude Code behavior. |
| hooks | `.claude/hooks/` | Injects context at session start. |
| agents | `.claude/agents/` | Define `trellis-research` and `trellis-implement`. |
| skills | `.claude/skills/` | Capability descriptions that auto-trigger or can be read on demand. |
| commands | `.claude/commands/trellis/` | Entry points explicitly invoked by the user. |

## Platform Integration Modes

### 1. Hook Driven

Claude Code triggers the session-start script on startup, clear, and compact, and that hook injects a `.trellis/` overview.

To change "what the AI knows at session start," inspect `.claude/settings.json` and `.claude/hooks/session-start.py`.

### 2. Self-Loading Agents

Sub-agent prompts are not rewritten by hooks. Each agent loads its own context: the dispatch prompt starts with `Active task: <task dir>`, and the agent reads `prd.md`, `design.md` / `implement.md` if present, and the relevant spec index.

To change how sub-agents load context, inspect the agent files themselves.

### 3. Main-Session Workflow

Work that does not need a sub-agent runs inline in the main session, guided by `.trellis/workflow.md` and the skills.

To change behavior, inspect `.trellis/workflow.md` and `.claude/skills/`.

## Local Modification Order

When the user asks to customize behavior, the AI should inspect files in this order:

1. Read `.trellis/workflow.md` to confirm the shared flow.
2. Read `.claude/settings.json` to see which hooks are registered.
3. Read `.claude/agents/`, `.claude/skills/`, and `.claude/commands/trellis/`.
4. Modify the local file closest to the user's need.
5. If the change affects the shared flow, synchronize `.trellis/workflow.md` or `.trellis/spec/`.

Do not modify only `.claude/` files and forget the shared workflow. Do not modify only `.trellis/workflow.md` and forget that `.claude/` entry points may still contain old descriptions.
