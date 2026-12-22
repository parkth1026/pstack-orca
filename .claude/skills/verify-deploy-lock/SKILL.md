---
name: verify-deploy-lock
description: Formally verify the pstack-orca installer lock and registry compare-and-swap with TLA+ TLC. Use when changing skill-placement.mjs acquireLock or deploy, reviewing concurrency or stale-lock handling, or checking whether two installers can run at the same time.
---

Read `.agents/skills/verify-deploy-lock/SKILL.md` from the repository root in full before driving the app. Resolve `features/`, `scripts/`, and `references/` relative to `.agents/skills/verify-deploy-lock/`.
