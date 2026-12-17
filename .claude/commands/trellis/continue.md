# Continue Current Task

Resume the active task. Figure out where it stands, then continue from there.

## Load context

```bash
python3 ./.trellis/scripts/get_context.py
```

This shows the current task, its status, git state, and recent commits.

## Decide where you are

- **No active task** — classify the request (small, medium, large; see
  `trellis-relay`), then either work inline or create a task.
- **`status=planning`, no `prd.md`** — planning. Load `trellis-brainstorm`.
- **`status=planning`, `prd.md` present** — resolve open decisions. For large
  tasks, use `trellis-relay` for plan review and user approval before `task.py start`.
  For medium tasks, start when the user has requested implementation and scope is clear.
- **`status=in_progress`** — read `prd.md` (and `design.md` / `implement.md` if
  present), then resume implementation or the final review.
- **`status=in_progress`, change done** — run the `trellis-check` final-review
  checklist, then Phase 3 (spec update, commit on user request, `finish-work`).

## Step detail

The full workflow lives in `.trellis/workflow.md`. To load one step in detail:

```bash
python3 ./.trellis/scripts/get_context.py --mode phase --step <X.X> --platform claude
```
