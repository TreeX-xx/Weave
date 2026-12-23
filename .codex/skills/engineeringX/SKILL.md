---
name: engineeringX
description: Lightweight implementation principles and self-review checklist for code changes.
---

# engineeringX

Use this checklist during implementation and self-review.

1. Check goals, project conventions, prior decisions and affected callers. Protect unrelated user edits. Clarify only material uncertainties. Do clear small edits directly.
2. Fix the cause across all affected paths with the smallest complete change. Reuse existing modules, names and tools. Tie each edit to a requirement. Keep responsibilities clear. Avoid speculative abstractions, dependencies and unrelated cleanup.
3. Run the fastest reliable checks for expected behavior, boundaries and failures. Extend existing tests for uncovered regressions or when required.
4. Inspect the diff for scope, stale references, imports and configuration. Report commands, paths, scope and results. Separate manual review, unrun checks (`not-run`) and risks. When authorized, save changed decisions, progress and each verified outcome for matched requirements. Read back or report what remains unsaved. Never claim success without running the check.

## When applicable

- For Task-bound work, cite the contract hash and fixed acceptance revisions. Ordinary xdo needs no reporting contract.
- For a lasting trade-off, use noteX to record the cost, limits, and conditions for revisiting it in the owning Note.
