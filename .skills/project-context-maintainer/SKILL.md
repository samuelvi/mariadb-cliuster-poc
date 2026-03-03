---
name: project-context-maintainer
description: Use when project behavior, architecture, tests, scripts, or documentation change and PROJECT_CONTEXT.md must stay accurate after each user request.
---

# Project Context Maintainer

## Overview
Keep `PROJECT_CONTEXT.md` as the canonical source of truth for humans and AI. Any meaningful project change must be reflected there in the same turn.

## When to Use
- A feature, endpoint, script, test, topology, or process changes.
- Documentation is added, moved, archived, or deleted.
- Verification outcomes change (passing/failing suites, known blockers).
- The user asks for status, roadmap, or consistency checks.

## Required Workflow
1. Identify changed behavior/files first.
2. Update `PROJECT_CONTEXT.md` sections impacted by those changes.
3. Keep dates and verification evidence concrete (commands + outcomes).
4. Ensure links to docs/scripts still resolve.
5. If docs were reorganized, reflect the new structure and archive decisions.
6. If any frontend file changed, run a fresh frontend build (`npm run build` in `src/dashboard`) before claiming completion.

## Scope Rules
- `PROJECT_CONTEXT.md` is authoritative over older narrative docs.
- Do not leave TODO prose in context docs; state current truth and next validated steps.
- Prefer concise, factual updates over speculative text.

## Completion Check
Before claiming completion, confirm:
- `PROJECT_CONTEXT.md` matches implemented code/tests/docs.
- Any new script/test/doc is referenced in context when relevant.
- Stale claims were removed or corrected.
- Frontend changes are visible in runtime (build executed and relevant container/process restarted if needed).
