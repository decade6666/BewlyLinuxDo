---
name: trellis-brainstorm
description: "梳理需求，制定开发计划。适用于需求不明确、有多种可选方案，或准备开发新功能、进行较大改动时。创建任务，起草需求文档，针对待决问题给出建议，明确范围和验收标准。"
---

# Trellis Brainstorm

Turn a request into requirements and a plan: a `prd.md` that says what the user
gets and how you will know it is done.

## Start a task

```bash
TASK_DIR=$(python3 ./.trellis/scripts/task.py create "<short task title>" --description "<one-line summary>" --slug <slug>)
```

Use a concise title and a slug without a date prefix; `task.py create` adds the
`MM-DD-` directory prefix. Update the generated `prd.md` as understanding grows.

## Evidence first

Answer from the repository before asking the user. Code, tests, configs, docs,
existing specs, and task history settle current behavior and technical constraints.
Ask only for decisions the repository cannot answer: what the user wants, scope
boundaries, UX preference, risk tolerance, acceptance behavior.

## Asking

Collect the user-owned decisions that are still open and ask them in one message,
each with a recommendation and why it matters. As many questions as there are real
decisions — not one per turn, and not none when the answer changes what to build.

Do not ask process questions (whether to search, whether to continue). Do the
evidence work directly.

## Artifacts

`prd.md` records:

- goal and user value
- confirmed facts
- requirements
- acceptance criteria (observable outcomes)
- out of scope
- open questions that still block planning

`design.md` and `implement.md` are optional. Write them when the task has
cross-slice contracts, ordering that matters, or risky files worth naming. A small
task can be `prd.md` alone.

Keep each file short and current. Fold resolved questions in rather than leaving
empty sections. Do not repeat the same fact in several sections.

## Finishing planning

Summarize the goal, scope, acceptance criteria, decisions and risks. Stop here for
planning-only requests. For authorized medium work, `task.py start` moves the task
to `in_progress` once user decisions are resolved. For large tasks, use
`trellis-relay` for a fresh read-only plan review and user approval before starting.
