# pstack-autopilot Decision & Channel Protocol

This companion protocol extends [SKILL.md](SKILL.md) for both manual `/pstack-autopilot` sessions and Orca project Bots.

## 1. North-Star Positioning & "No Blind Box"

- `pstack-autopilot` = `poteto` engineering principles + turnkey engineering best practices accessible to non-experts.
- Its primary job is helping users make **high-quality product decisions with minimal cognitive load** — never dumping raw engineering mechanics on the user and never guessing silently on contested product intent.
- **No Blind Box (WYSIWYG before sign-off)**: Users must clearly see what the final outcome will look like and how it affects their experience *before* deciding. Never ask a user to sign off on an abstract wall of text when a comparison table, interactive HTML report, or visual prototype can show the concrete result.

## 2. Product-Angle Triage & Noise Filtering

Inspect facts first (direct repo reads in manual sessions; one read-only `routing.judgment` worker for Bots). Before asking the user anything, filter every candidate question through this two-way gate:

### What belongs to the user vs. autonomous defaults

- **Ask strictly from the user/product angle**: Focus only on product direction, requirement boundaries, deliverable shape, user-visible impact, and workflow or habit changes. NEVER burden users with low-level engineering trivia (internal schemas, helper script layout, refactor mechanics, internal naming, or plumbing details).
- **Autonomous default gate (filter out noise)**: Decide autonomously without interrupting the user whenever ALL four criteria hold:
  1. **Reversible**: low rollback cost with no destructive data loss or external write.
  2. **Within scope**: strictly inside the agreed goal and boundaries.
  3. **Zero red-line**: no security, privacy, permission, or external-action boundary crossed (push, merge, PR/MR, publish, deploy, delete, external message).
  4. **High confidence (`>70%`)**: backed by verified repository facts, tests, or established project standards.
  Record every autonomous default immediately via the 4-layer audit trail in Section 5.
- **Escalate to the user ONLY when**:
  - Confidence is genuinely contested (`<=70%`) with real competing product tradeoffs,
  - The action is irreversible or performs an external write, or
  - Product intent crosses repositories or shifts user-facing behavior outside confirmed scope.

### Required decision payload

Every user-facing decision round (batched at most three product questions together) MUST include:

1. **Known facts**: concrete repo, runtime, or research evidence already verified.
2. **Explicit recommendation**: the recommended option and why it fits best.
3. **Per-option user impact**: scope, benefits, and costs/tradeoffs of each option in plain user terms.
4. **Calibrated recommendation/confidence percentages summing to `100%`**: assign explicit weights across all options (for example, `Option A 60% / Option B 40%` or `50% / 35% / 15%`) grounded in evidence rather than inflated certainty.

## 3. 3-Tier Decision Input Fidelity

Match the decision artifact to complexity so the user never opens a blind box:

| Tier | Decision Class | Required Decision Input |
| --- | --- | --- |
| **Tier 1** | Simple or local tradeoff (bounded copy, single toggle, minor scope fork) | Structured `Needs you` card (or concise structured choices in manual sessions) + brief text + calibrated percentages summing to `100%`. |
| **Tier 2** | Complex or high-impact decision (major technical/architecture selection, multi-module direction, migration strategy, behavior matrix) | Deep research + multi-dimensional comparison delivered as a **standalone interactive HTML visual comparison report** (single self-contained file, zero external requests, light/dark theme-aware, structured matrix, tradeoffs, recommendation, and `100%` calibrated percentages) — never a wall of plain text. |
| **Tier 3** | UI, visual, or UX decision (layout, styling, interactive flows, dashboards, copy-with-layout) | **High-fidelity preview** before asking: generated image mockup (`PNG`/`WEBP`) or a near-final interactive standalone HTML UI/UX prototype (clickable states, realistic content, light/dark theme-aware) so the user literally sees the final product before deciding. For novel UI choices with no precedent, compare 2–3 disposable prototypes side-by-side. |

## 4. Orca Native Channel Matrix (Dual-Track HTML + Decision Options)

Deliver visual artifacts and decision controls together so desktop chat, notifications, mobile, and paired IM stay aligned:

- **Track A — Chat inline rendering (zero context-switch)**:
  - Only when `ORCA_CHAT_SCRATCH_DIR` is set and writable: write one complete standalone `.html` file (`< 512 KB`, zero network requests) directly inside `ORCA_CHAT_SCRATCH_DIR` and embed it inline using `::orca-visual{file="<filename.html>" title="<concise title>"}` with a bare filename (never a path) for immediate in-chat viewing, standalone browser pop-out, and automatic light/dark theme sync.
  - When `ORCA_CHAT_SCRATCH_DIR` is unset or unwritable: **skip `::orca-visual` completely** (never emit a broken directive pointing to another directory). Deliver the report or prototype via `--file` attachment or an openable out-of-repo file path paired with structured choices.
  - When showing a pure PNG/WebP mockup inline in an Orca chat with a writable `ORCA_CHAT_SCRATCH_DIR`: copy the image into `ORCA_CHAT_SCRATCH_DIR` and wrap it in a minimal standalone `.html` page (`<img src="<mockup.png>">`, `< 512 KB`, no external CDN scripts, libraries, or fonts) directly inside `ORCA_CHAT_SCRATCH_DIR` for `::orca-visual`, while also attaching the image via `--file` on the `Needs you` card.
- **Track B — `Needs you` card co-attachment (notifications & mobile)**:
  - Attach the exact same HTML report and/or image mockups directly to the Item's `Needs you` card so users opening notifications or mobile see the visual preview right above the decision buttons:

```sh
orca bot item set <n> --status needs-you --comment-file '<summary.md>' --file '<report.html>' [--file '<mockup.png>'] --ask '<question>' --option '<option-1>' --option '<option-2>' --recommended <k>
```

  - In manual sessions without a Bot Item, pair the inline `::orca-visual{file="<filename.html>" title="<concise title>"}` preview (only when `ORCA_CHAT_SCRATCH_DIR` is set and writable; otherwise provide the openable out-of-repo file path) with the host's native structured question card (or concise numbered options with calibrated percentages summing to `100%`).
- **Cross-channel reach & sharing rules**:
  - **Owner external DM (`orca bot post --to owner`)**: Sends an external message to paired Feishu, Telegram, or iMessage, so it is a red-line external action. Use `orca bot post --to owner --text '<summary>'` (or `--text-file '<summary.md>'`) for high-priority blocking nudges or periodic summaries **ONLY with explicit owner opt-in / prior channel authorization**. Without explicit external-DM authorization, stay inside the active Orca chat and Item timeline — never send unauthorized external DMs by default.
  - **Waking Slack threads**: Support both file attachments and interactive buttons via `orca bot reply --text '<summary>' --file '<report.html>' --choice '<option-1>' --choice '<option-2>'` (or `--card-file '<card.json>'` alone for a Slack card; `--choice` and `--card-file` are supported in waking Slack threads only).
  - **Waking Feishu / Lark chats**: Support file attachments via `orca bot reply --text '<summary>' --file '<report.html>'` paired with weighted numbered text options (summing to `100%`) or the native Item `Needs you` card — **never** use or claim `--choice` buttons or `--card-file` on Feishu/Lark.
  - **Public sharing through Orca (`orca artifacts share '<report.html>'`)**: Call `orca artifacts share '<report.html>'` **ONLY when the user explicitly asks to publish through Orca**, never auto-sharing internal drafts or reports. A generic request for "a link", "a page", or an external URL is **not** authorization to publish through Orca, and if the user names another host or provider, honor the user's named provider instead. On `artifact_sharing_disabled` or `sharing_unavailable_on_host`, nothing was uploaded; do not retry, and deliver the file another way.

## 5. 4-Layer Asynchronous Audit Trail for Autonomous Decisions

Autonomous `>70%` reversible defaults must remain transparent, reviewable, and easy to override without spamming `Needs you` interruptions:

1. **Layer 1 — Zero-interruption ledger**:
   - **Bot sessions**: log each autonomous default immediately via `orca bot item comment <n> --text '<4-field entry>'` (or `--text-file '<entry.md>'`) while keeping the Item `In progress`.
   - Use a consistent 4-field entry:
     - **Chosen default**: what was selected.
     - **Observed evidence**: verified repo, test, or standard evidence supporting `>70%` confidence.
     - **Rejected alternative**: what was declined and why.
     - **User impact & rollback cost**: observable effect and exact undo path.
   - **Manual sessions (without a Bot Item)**: write the same 4-field entries to a durable out-of-repo decision log (kept hidden from blind judges).
2. **Layer 2 — Checkpoint rollup**:
   - At the next natural human checkpoint (milestone preview, pre-merge `Needs you`, or final `/ketchup` handoff), include a compact **Autonomous Decisions Rollup** table (Markdown table or dedicated section in the inline HTML report) so the user can scan and override any default in seconds.
3. **Layer 3 — Light preview / non-blocking summary**:
   - **Bot sessions**: for high-visibility previews that need no questionnaire, post an ask-less preview with `orca bot item set <n> --status needs-you --comment '<preview summary>'` (or `--comment-file '<preview.md>'`, omitting `--ask`). For periodic or batch non-blocking summaries across work items, use `orca bot post --to owner --text '<digest>'` (or `--text-file '<digest.md>'`) **ONLY with explicit owner opt-in / prior channel authorization**; otherwise post inside the active Orca chat or Item timeline.
   - **Manual sessions (without a Bot Item)**: post a concise non-blocking inline summary/preview in the active chat (optionally paired with `::orca-visual` when `ORCA_CHAT_SCRATCH_DIR` is set and writable).
4. **Layer 4 — Durable evidence archive**:
   - `ORCA_CHAT_SCRATCH_DIR` lives only for the chat lifetime, and `orca bot item link <n> <ref>` stores a **mutable reference** (whereas `orca bot item comment <n> --text '<summary>' --file '<path>'` stores a **frozen snapshot**).
   - Save long-term decision reports, UI/UX prototypes, and decision logs to a **stable out-of-repo path** (outside `ORCA_CHAT_SCRATCH_DIR` and hidden from blind judges).
   - **Bot sessions**: attach frozen point-in-time snapshots via `orca bot item comment <n> --text '<summary>' --file '<path>'` (or `--text-file '<summary.md>'`) and link durable live references via `orca bot item link <n> <ref>` (stable out-of-repo file path, URL, or PR ref) so decision rationale remains traceable even after the Item is closed.
   - **Manual sessions (without a Bot Item)**: write a durable out-of-repo evidence index recording those stable paths and include them in the session summary and final `/ketchup` handoff.
