---
name: trellis-break-loop
description: "修复缺陷后复盘根因，分析之前的修复为何失效，找出预防措施并写入项目规范，避免同类问题反复出现。"
---

# Break the Loop

After a bug is fixed, analyze it so the same class of bug does not come back.

## Root cause category

| Category | Looks like |
|---|---|
| Missing spec | No documented way to do it |
| Cross-layer contract | Two layers disagree on shape |
| Change propagation | One place changed, callers missed |
| Test gap | Unit passes, combined fails |
| Implicit assumption | Code relies on something undocumented |

## Why earlier fixes failed

Surface fix (symptom, not cause), incomplete scope, a tool that missed the case, or
a mental model that stayed in one layer.

## Prevention

Pick the mechanism that fits: a spec update, a structural change that makes the
error impossible, a compile-time check, a runtime check, a test, or a review item.

## Capture

The value is in what you leave behind, not the analysis text. Update the relevant
`.trellis/spec/` file (or thinking guide in `.trellis/spec/guides/`) with the
lesson, and say which files you changed. If nothing is worth recording, say so.

When several causes are plausible, weigh them: state what you believe before
investigating, update it as evidence arrives, look for evidence that tells the top
candidates apart, and say how confident you are rather than guessing.
