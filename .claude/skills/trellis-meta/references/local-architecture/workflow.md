# Local Workflow System

`.trellis/workflow.md` is the Trellis workflow source of truth inside the user project. An AI does not need Trellis source code to understand how the current project should move tasks forward; this file is enough.

## File Responsibilities

`.trellis/workflow.md` has three responsibilities:

1. **Explain workflow phases**: Plan, Execute, Finish.
2. **Define skill routing**: which skill or agent the AI should use when the user expresses a certain intent.
3. **Define next actions per phase**: the AI reads the file and decides where to continue.

## Current Phase Model

```text
Phase 1: Plan    -> clarify what to build, produce prd.md and required research
Phase 2: Execute -> implement against the PRD and specs, then check
Phase 3: Finish  -> final verification, preserve lessons, and wrap up
```

Each phase contains numbered steps, such as `1.3 Configure context`. These numbers are not runtime fields in `task.json`; they are workflow structure for AI and humans to read.

## Skill Routing

Claude Code supports both paths:

- Medium and large tasks: create a task, write `prd.md`, then dispatch a `trellis-implement` sub-agent (see `trellis-relay`).
- Small tasks: the main session implements directly.

When changing local AI behavior, update the routing descriptions in `workflow.md` first, then check whether the corresponding `.claude/` skill, command, or agent files need to stay in sync.

## Phase Model And Routing

If the user wants to change policies such as "whether to create a task when there is no task," "when task creation may be skipped," or "whether sub-agents are required," edit the Phase Index and the routing table in `workflow.md`.

## Local Modification Patterns

Common changes:

| Goal | Edit point |
| --- | --- |
| Add a phase | Update the Phase Index, phase body, routing, and state blocks. |
| Change task creation policy | Update the Phase Index and Phase 1 description. |
| Change the default implementation/check path | Update Phase 2 and skill routing. |
| Change the wrap-up flow | Update Phase 3 and `finish-work` related descriptions. Note the current split: Phase 3.4 = AI-driven code commits (batched, user-confirmed), Phase 3.5 = `/finish-work` (archive + record session). `/finish-work` refuses to run if the working tree is dirty. |
| Change when to dispatch a sub-agent | Update the Phase Index and Phase 2 description. |

After editing, make the AI reread `.trellis/workflow.md`; do not assume the flow from the old conversation is still valid.

## Relationship To `.claude/` Files

`workflow.md` is the semantic center of the local workflow, but `.claude/` also has entry files:

- skills, such as `trellis-brainstorm` and `trellis-check`.
- commands/prompts/workflows, such as continue and finish-work.
- hooks, such as SessionStart injection.

If only `workflow.md` changes, the `.claude/` entry files may still contain old language. When the user wants to change "what the AI actually does," also inspect `.claude/skills/`, `.claude/agents/`, and `.claude/commands/`.
