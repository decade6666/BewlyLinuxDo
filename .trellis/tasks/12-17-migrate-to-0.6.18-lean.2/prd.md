# Migration Task: Upgrade to v0.6.18-lean.2

**Created**: 2026-12-17
**From Version**: 0.6.17
**To Version**: 0.6.18-lean.2
**Assignee**: unknown

## Status

- [ ] Review migration guide
- [ ] Update custom files
- [ ] Run `trellis update --migrate`
- [ ] Test workflows

---

## v0.6.18-lean.1 Migration Guide

# 0.6.17 → 0.6.18-lean.1: Trellis is now Claude Code only

This build of Trellis is a personal fork that supports **Claude Code only**.
Every other platform integration (Cursor, Codex, Gemini CLI, OpenCode, Copilot,
Qoder, CodeBuddy, Droid, Kiro, Kilo, Trae, Grok, Kimi Code, ZCode, Pi, Snow,
Antigravity, Devin, Reasonix, OMP, and the shared `.agents/skills/` root) has
been removed from the CLI, the Python runtime, the templates and the docs.

## What happens to the files those platforms left in your project

All of them are listed as `delete` actions in this release. `trellis update`
only removes a file when its content still matches the template Trellis
installed. Anything you edited, and any file Trellis never wrote, is **kept**:
it is printed at the end of the run, and its tracking entry is dropped so a
later `trellis uninstall` cannot delete it either.

## What you need to do

1. Review the list of files the update prints. Unmodified retirement files are
   removed automatically; edited ones are listed under "kept".
2. Run `trellis update --migrate`. Without `--migrate` the update stops and
   changes nothing, because this is a breaking release.
3. Delete by hand any retired file you still want to remove but that Trellis
   kept because you had edited it.

A full snapshot of the retired directories is written to
`.trellis/.backup-<timestamp>/` before anything is deleted, so every removed
file can be restored from there.

## What the lean workflow changes for Claude Code

This release also moves Trellis to a leaner Claude Code workflow:

- The per-turn workflow-state hook (`inject-workflow-state.py`) and the
  sub-agent context hook (`inject-subagent-context.py`) are gone. Context now
  loads from `prd.md`, `design.md`, `implement.md` and the spec indexes the
  implementer reads itself.
- The `trellis-check` sub-agent definition is retired; `trellis-check` is the
  main-session review skill. The `trellis-before-dev` skill is folded into the
  `trellis-implement` agent.
- Any stale `UserPromptSubmit` / `PreToolUse` entries in `.claude/settings.json`
  that pointed at the retired hooks are removed automatically, even if you had
  edited that file. Your other hooks are left alone.


### AI Assistant Instructions

When helping with this migration:

- This is a Claude-only fork. Do not re-add platform directories (`.cursor/`,
  `.codex/`, `.gemini/`, `.opencode/`, `.agents/`, `.github/copilot/`, …) or
  suggest initialising them; `trellis init` only writes `.claude/`.
- Confirm the user ran `trellis update --migrate`. A plain `trellis update`
  exits non-zero on purpose until they do.
- Files the run lists as "kept" were modified locally or never installed by
  Trellis. Leave them alone unless the user asks; do not delete a "kept" file
  on your own.
- If the user wants a retired file back, restore it from the
  `.trellis/.backup-<timestamp>/` snapshot rather than recreating it by hand.
- `.trellis/workflow.md`, the Python scripts and `.claude/` are still managed by
  `trellis update`; run it again after manual cleanup so their hashes match.


