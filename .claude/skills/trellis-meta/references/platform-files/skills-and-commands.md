# Skills And Commands

Skills and commands are the entry points through which the user and the AI interact with Trellis.

## Conceptual Differences

| Type | Trigger mode | Best for |
| --- | --- | --- |
| skill | AI auto-match or explicit user mention | Long-term capabilities, workflow rules, modification guides. |
| command | Explicit user invocation | Clear operation entry points such as continue and finish-work. |

Trellis skills share one semantic set: brainstorm, check, update-spec, break-loop, plus bundled skills (`trellis-meta`, `trellis-spec-bootstrap`, `trellis-session-insight`, `trellis-channel`, `trellis-relay`). Multi-file built-in skills such as `trellis-meta` use layered references.

## Paths

| Entry | Path |
| --- | --- |
| Skills | `.claude/skills/` |
| Commands | `.claude/commands/trellis/` |

## Skill Structure

A common skill is a directory:

```text
trellis-meta/
├── SKILL.md
└── references/
```

`SKILL.md` should tell the AI:

- When to use this skill.
- Which reference to read first for the current task.
- What not to do.

References hold longer explanations so the entry file does not contain everything.

## Command Structure

Commands are single files. Their content should include:

- When to use it.
- Which `.trellis/` files to read.
- Which scripts to run.
- How to report after completion.

They should not store task state; task state belongs in `.trellis/tasks/` and `.trellis/.runtime/`.

## Local Change Scenarios

| User need | Edit location |
| --- | --- |
| Change AI auto-trigger rules | The corresponding skill's frontmatter description. |
| Change user command behavior | The corresponding command file. |
| Add a project-local skill | `.claude/skills/<name>/`. |
| Change finish/continue entry points | `.claude/commands/trellis/`. |

## Modification Principles

1. **Keep entry files short; references carry long content**. This matters especially for multi-file skills like `trellis-meta`.
2. **Make trigger descriptions specific**. A description that is too broad can mis-trigger; one that is too narrow may not trigger.
3. **Put project-specific capabilities in local skills**. Do not put team-private flows into public `trellis-meta`.

If the user only wants local AI to know one more project rule, usually create a project-local skill or update `.trellis/spec/` instead of changing a Trellis built-in skill.
