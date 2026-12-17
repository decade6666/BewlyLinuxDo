# Finish Work

Wrap up the session: archive the active task and record the journal. Code commits
are not done here — do those before invoking this, on the user's request.

## Survey

```bash
python3 ./.trellis/scripts/get_context.py --mode record
```

Shows your active tasks, git status, and recent commits. If other tasks look done
(merged, acceptance met), mention them once and archive only those the user
confirms — default is no. The current active task is always archived below.

## Check for uncommitted work

```bash
git status --porcelain
```

Ignore paths under `.trellis/workspace/` and `.trellis/tasks/` — the archive and
journal steps manage those.

- **Paths from this task** — stop and say so. The user returns to the commit step;
  do not commit from here.
- **Paths from other work** — name them once and continue.
- **Unsure** — ask once whether they are this task's or another window's.

## Archive

```bash
python3 ./.trellis/scripts/task.py archive <task-name> --no-commit
```

At minimum the current active task, plus any extra tasks the user confirmed. Skip if
there is no active task and nothing was confirmed.

## Record the journal

```bash
python3 ./.trellis/scripts/add_session.py --no-commit \
  --title "Session Title" \
  --commit "hash1,hash2" \
  --summary "Brief summary"
```

Use the work-commit hashes (not the archive commit) for `--commit`.
