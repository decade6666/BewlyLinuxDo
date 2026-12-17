---
name: trellis-check
description: "在改动完成后、验收前做最后检查。由主会话对照任务范围、验收标准和项目规范审查实际改动，并运行代码规范检查、类型检查和测试。"
---

# Final Review

A short checklist for the main session before accepting a change. This is the one
review, not a per-step ritual.

## What changed

```bash
git diff --name-only
git diff
```

Read the actual diff, not only a summary.

## Against the task

- Does the change satisfy the acceptance criteria in `prd.md`?
- Does it follow the relevant `.trellis/spec/**/index.md` guidelines?
- Does it touch files the task did not ask for?

## Quality

- Lint, type-check, and tests pass for the changed scope.
- New behavior has a test; bug fixes have a regression test.
- No debug logging, suppressed warnings, or type-safety bypasses left in.
- No abstraction, config, or fallback added for a case that cannot happen.

## Scope

- Any tidying of code the task did not require?
- Any fix applied at the caller instead of where the behavior actually lives?
- Any file changed that the acceptance criteria do not mention?

## Result

Report mechanical issues and fix them in place; re-run the checks. For a design or
judgment issue (naming, module boundary, public interface), record the evidence and
your recommendation and stop — do not rewrite it inside the review.
