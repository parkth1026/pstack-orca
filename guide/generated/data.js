// Auto-generated from upstream cursor/plugins/pstack by scripts/build-guide.mjs. Do not edit.
window.PSTACK_GUIDE_DATA = {
  "version": "0.15.51",
  "commit": "a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e",
  "playbooks": [
    {
      "name": "investigation",
      "description": "a read-only question. how does x work, why was y built this way, are we sure."
    },
    {
      "name": "bug fix",
      "description": "reproduce a defect, root-cause it, and fix with runtime evidence."
    },
    {
      "name": "perf",
      "description": "trace a measured slowness and improve it against a baseline."
    },
    {
      "name": "hillclimb",
      "description": "sustained, scientific improvement of one metric against a target, looping hypotheses with before/after measurement and one commit per accepted win."
    },
    {
      "name": "runtime forensics",
      "description": "diagnose a live symptom (leak, idle-cpu spin, glitch) from instrumentation."
    },
    {
      "name": "trace forensics",
      "description": "diagnose a captured profiling artifact (cpuprofile, trace, spindump, heap snapshot)."
    },
    {
      "name": "feature",
      "description": "new or changed behavior, built from a named data shape."
    },
    {
      "name": "refactoring",
      "description": "a behavior-preserving change to structure or shape."
    },
    {
      "name": "prototype",
      "description": "a throwaway sketch to make a design or behavioral decision cheaply, or to settle an empirical fork by observing it."
    },
    {
      "name": "visual parity",
      "description": "pixel-exact ui equivalence between two implementations."
    },
    {
      "name": "authoring a skill",
      "description": "writing or editing a SKILL.md."
    },
    {
      "name": "eval",
      "description": "test how a skill or prompt change affects agent behavior, blinded."
    },
    {
      "name": "babysit",
      "description": "drive a pr or a stack to merge-ready: conflicts, review threads, ci."
    },
    {
      "name": "shipping",
      "description": "independently verify a green stack, then land the contiguous verified run bottom-up through github by default or origin when available."
    },
    {
      "name": "autonomous run",
      "description": "drive a long task to completion without stopping."
    },
    {
      "name": "autopilot-full",
      "description": "run independent prs to merged with one owner per pr. a swarm verifies each code-ready head, and every later change to the patch gets a fresh check."
    },
    {
      "name": "autopilot-stack",
      "description": "autopilot-full without the merge. build and verify prs for the operator to review and land, stacking a pr only on a pr it builds on."
    },
    {
      "name": "session pickup",
      "description": "resume or take over a prior agent's in-flight work."
    },
    {
      "name": "pause safely",
      "description": "suspend in-flight work cleanly so it can be resumed later."
    },
    {
      "name": "multi-phase plan",
      "description": "work that spans phases or stacked PRs."
    },
    {
      "name": "worktree cleanup",
      "description": "reclaim disk by pruning merged or abandoned worktrees and stale ios simulators, safety-gated."
    },
    {
      "name": "opening a pr",
      "description": "open a ready pr from small ordered commits with a conventional commits title and a briefing-style body. invoked at the end of every other playbook."
    }
  ],
  "skills": [
    {
      "name": "/poteto-mode",
      "when": "default entry point for any non-trivial task."
    },
    {
      "name": "/poteto-help",
      "when": "you're new to pstack, or unsure which skill, playbook, or principle fits. finds out what you're trying to do, answers that part, and hands you a prompt to type. runs only when you type /poteto-help."
    },
    {
      "name": "/in-your-own-words",
      "when": "you want the agent to play back your goal and the problem before it starts. runs only when you type /in-your-own-words."
    },
    {
      "name": "/sharpen",
      "when": "you want a prompt made deeper, not bigger, before you send it: what a top professional would do that you didn't ask for, the raw material they'd start from, their methods and tools, and an outside check that the result is right. hands back the rewritten prompt, which asks the agent to prototype any choice an experiment can settle and leaves product and preference choices to you. doesn't do the task. runs only when you type /sharpen."
    },
    {
      "name": "/reframe",
      "when": "you can't name what you're building, so you can't ask an agent for it clearly. starts from your files and your own words. if they could describe more than one problem, it lists the two or three it could be, with the sign that tells each apart, and picks the likeliest. then it gives 8 to 12 expert terms ranked by how much they'd change what you build, each tied to the part of your description it names and to a real project whose link it checked. borrows terms from 2 or 3 neighboring fields that solved the same problem under other names, says where each analogy breaks, then rewrites your description with the new words. runs only when you type /reframe."
    },
    {
      "name": "/how",
      "when": "you want a walkthrough of how a subsystem works."
    },
    {
      "name": "/why",
      "when": "you want to know why something was built this way. answers from the record, not the code: the commits and pr discussions that introduced it and each later change, and other sources when that trail is thin. cites what the authors wrote, marks its own inferences, and says what the record does not answer."
    },
    {
      "name": "/recall",
      "when": "you're starting or resuming work and want your recent context on a topic rebuilt from your own chat history and the shared record, handed back as a tight current-state brief."
    },
    {
      "name": "/ketchup",
      "when": "you want what changed in this chat since your last message, in plain words and small visuals, with every item waiting on you listed and decidable from the reply alone, even when that makes the reply long."
    },
    {
      "name": "/ketchup-video",
      "when": "you want the /ketchup catch-up as a short subtitled video of slides, with the calls waiting on you as text under it."
    },
    {
      "name": "/blast-radius",
      "when": "you have a small-looking change and want to know what else it could break, with the one fact it's safe because of proven by running code, not asserted."
    },
    {
      "name": "/architect",
      "when": "you're about to write code that crosses a function boundary and want the caller's usage, types, and module shape settled first."
    },
    {
      "name": "/arena",
      "when": "you want N parallel attempts at the same thing, then to grab the best parts of each."
    },
    {
      "name": "/swarm",
      "when": "you want N parallel workers across different slices or races, then one aggregated report."
    },
    {
      "name": "/interrogate",
      "when": "you have a diff and want different models to try to break it, keeping only findings a run proves."
    },
    {
      "name": "/automate-me",
      "when": "you want your own -mode skill, drafted from how you've actually worked."
    },
    {
      "name": "/make-bot-ui",
      "when": "you want a page or dashboard whose buttons wake a Grok Bot over a webhook, including the sender-key handoff and Tailscale."
    },
    {
      "name": "/setup-pstack",
      "when": "you want to pick which models pstack uses per role. detects your models and writes a config rule."
    },
    {
      "name": "/reflect",
      "when": "a long task landed and you want the recipe captured as a skill edit."
    },
    {
      "name": "/correct",
      "when": "you keep correcting agents for the same mistakes. mines history for mistake classes, fixes each at the highest level that works (architecture, then types, lint, and ci, then tests, with docs last), and keeps a table pairing each rule with what enforces it."
    },
    {
      "name": "/no-prose",
      "when": "you want to cut agent-facing markdown bloat. inventories docs, rules, and skills, replaces enforceable claims with code, types, lints, or tests, deletes dead prose, and drops surviving text that fails blinded ablation."
    },
    {
      "name": "/teach",
      "when": "you want to actually understand a change or subsystem, not just have it summarized. runs how + why and weaves one plain explanation, built up diagram by diagram."
    },
    {
      "name": "/tdd",
      "when": "you're fixing a bug and there's a cheap local test path. write the failing test first, then the fix."
    },
    {
      "name": "/benchmark-checklist",
      "when": "you ran a benchmark or measured a speedup or regression. vets the number (limiter, tuning, errors, repeat runs, end-to-end relevance) before you report or act on it."
    },
    {
      "name": "/no-comments",
      "when": "strip comments before review; spawns Comment Sicko, fixes accepted findings, offers encodings for claimed constraints."
    },
    {
      "name": "/typescript-best-practices",
      "when": "you're reading or editing typescript. grounds the type-system-discipline principle in syntax."
    },
    {
      "name": "/figure-it-out",
      "when": "no bundled playbook fits. designs a rigorous, auditable playbook for the task."
    },
    {
      "name": "/show-me-your-work",
      "when": "you want a reviewable decision trail. logs decisions to a tsv you can commit."
    },
    {
      "name": "/create-verification-skill",
      "when": "your project has no scripted way to prove app behavior. generates a project-local verify skill with a feature map, for any language or platform."
    },
    {
      "name": "/maintain-verification-skill",
      "when": "your verify skill's feature map has drifted from the app. source wave + one live pass, at most one PR of proven corrections."
    },
    {
      "name": "/create-formal-verification-skill",
      "when": "tests can't reach the case that breaks a race, retry, state machine, parser, or unsafe code. verifies one property with the tool that fits and generates a project-local skill to recheck it on every change."
    },
    {
      "name": "/maintain-formal-verification-skill",
      "when": "code your formal verification covers has changed since it was last checked. updates the model, harness, or properties to match the code, reruns, and says whether each failure is drift in the verification or a bug in the code."
    },
    {
      "name": "/statechart",
      "when": "someone who owns the behavior or proof needs to see it, not read a spec. checks a tla+ model or a lean 4 proof, draws it as mermaid, marks each rule break or unproven gap, and gives the shortest path to each one."
    },
    {
      "name": "/unslop",
      "when": "you're cleaning up writing. removes AI tells."
    },
    {
      "name": "/bro",
      "when": "you want the last message restated in plain human language, no jargon."
    },
    {
      "name": "/technical-writing",
      "when": "layered doc standard (Diátaxis + Google developer style + STE + Global English) for docs, RFCs, readmes, PR descriptions, commit messages."
    }
  ],
  "principles": [
    {
      "name": "laziness-protocol",
      "group": "core",
      "rule": "Bias toward deletion and the smallest change that solves the problem."
    },
    {
      "name": "foundational-thinking",
      "group": "core",
      "rule": "Apply before writing logic: choosing core types and data structures, sequencing scaffold-vs-feature work, asking what concurrent actors share. Get the data structures right so downstream code becomes obvious."
    },
    {
      "name": "redesign-from-first-principles",
      "group": "core",
      "rule": "Redesign as if the requirement had been a foundational assumption from day one, instead of bolting it on."
    },
    {
      "name": "attack-the-premise",
      "group": "core",
      "rule": "Apply when two or more fixes that share one premise have failed the same gate. Write the premise down and test it directly before you write another fix that assumes it."
    },
    {
      "name": "subtract-before-you-add",
      "group": "core",
      "rule": "Remove dead weight, redundant validators, and stub references first, then build on the simpler base."
    },
    {
      "name": "minimize-reader-load",
      "group": "core",
      "rule": "Count layers between question and answer, and hidden state in the reader's head; collapse one-caller wrappers and shrink mutable scope."
    },
    {
      "name": "outcome-oriented-execution",
      "group": "core",
      "rule": "Apply during planned rewrites and migrations with explicit phase boundaries. Converge on the target architecture; don't preserve smooth intermediate states with throwaway compatibility code."
    },
    {
      "name": "experience-first",
      "group": "core",
      "rule": "Choose user delight over implementation convenience; ship fewer polished features over more rough ones."
    },
    {
      "name": "exhaust-the-design-space",
      "group": "core",
      "rule": "Build 2-3 competing prototypes and compare side by side before committing."
    },
    {
      "name": "build-the-lever",
      "group": "core",
      "rule": "Apply to any non-trivial work, not just bulk work: edits, migrations, analyses, checks. Build the tool that does it or proves it (codemod, script, generator, or a skill your subagents follow) instead of working by hand. The tool is the artifact a reviewer can rerun."
    },
    {
      "name": "model-the-domain",
      "group": "architecture",
      "rule": "Encode the domain in a structure instead of scattered conditionals."
    },
    {
      "name": "boundary-discipline",
      "group": "architecture",
      "rule": "Concentrate guards at system boundaries (CLI, config, network, external APIs); trust internal types and keep business logic in pure functions."
    },
    {
      "name": "type-system-discipline",
      "group": "architecture",
      "rule": "Make illegal states unrepresentable, brand semantic primitives, parse external data at boundaries, exhaust variants, derive from authoritative schemas."
    },
    {
      "name": "make-operations-idempotent",
      "group": "architecture",
      "rule": "Converge to the same end state regardless of partial prior runs."
    },
    {
      "name": "migrate-callers-then-delete-legacy-apis",
      "group": "architecture",
      "rule": "Migrate callers and delete the old API in the same wave instead of preserving compatibility layers."
    },
    {
      "name": "separate-before-serializing-shared-state",
      "group": "architecture",
      "rule": "Eliminate the sharing first; serialize structurally only when one shared writer is a real invariant."
    },
    {
      "name": "prove-it-works",
      "group": "verification",
      "rule": "Apply after completing a task, before declaring done. Verify against the real artifact (run the feature, read the actual value, inspect the diff), not a proxy, self-report, or 'it compiles.'."
    },
    {
      "name": "fix-root-causes",
      "group": "verification",
      "rule": "Trace each symptom back to the first place the system went wrong and fix it there. A guard is a fix only when the state it handles is legitimate."
    },
    {
      "name": "sequence-verifiable-units",
      "group": "verification",
      "rule": "Apply to multi-step work (sweeps, migrations, runs of similar edits) and to how you stack commits and PRs. Break work into small units that each end in a verifiable state, check each before the next, and order delivery so the sequence proves itself to a reviewer."
    },
    {
      "name": "test-behavior-not-implementation",
      "group": "verification",
      "rule": "Apply when you write, change, or keep a test. Assert what the code's users can observe, so the test fails when that behavior breaks and keeps passing when only the internals change."
    },
    {
      "name": "explain-the-number",
      "group": "verification",
      "rule": "Apply before you trust, report, or act on a number you measured: a speedup, a regression, a throughput, a latency, or an eval result. Find what limits it, and rule out that it measured something other than the work you think."
    },
    {
      "name": "guard-the-context-window",
      "group": "delegation",
      "rule": "Route bulk to subagents; keep summaries in the main thread, not raw payloads."
    },
    {
      "name": "never-block-on-the-human",
      "group": "delegation",
      "rule": "Proceed, present the result, let the human course-correct after the fact; reserve confirmation for irreversible actions."
    },
    {
      "name": "encode-lessons-in-structure",
      "group": "meta",
      "rule": "Encode the rule as a lint, metadata flag, runtime check, or script instead of more text."
    }
  ],
  "chapters": [
    {
      "id": "overview",
      "file": "README.md",
      "number": "00",
      "title": "The pstack guide",
      "markdown": "# The pstack guide\n\npstack works best when you stop micromanaging the agent. You describe what you want and how you'll know it's done. `/poteto-mode` picks the playbook, runs the other skills as the steps need them, and shows you the evidence. This guide teaches that habit with realistic prompts.\n\nHere's what you'll learn:\n\n1. [Set up pstack](./01-setup.md). Install the plugin and pick your models.\n2. [Route work through `/poteto-mode`](./02-poteto-mode.md). Give it a goal and watch it pick a playbook.\n3. [Understand the code](./03-understand.md). A read-only investigation, then `/how`, `/why`, `/teach`, and `/recall` before you edit anything.\n4. [Design the change](./04-design.md). `/architect`, `/arena`, `/swarm`, `/interrogate`, prototypes, and plans before code locks in a shape.\n5. [Build and clean the change](./05-build-and-clean.md). The build playbooks, `/tdd`, `/unslop`, and `/no-comments`.\n6. [Verify and ship](./06-verify-and-ship.md). Prove behavior on the real app, formally verify what tests rarely reach, vet numbers with `/benchmark-checklist`, then open a focused PR and drive it to merged.\n7. [Run work while you sleep](./07-overnight.md). Trust before loops, an overnight contract, a decision log you can audit, and Projects and automations that scale past one agent.\n8. [Steer with principle names](./08-principles.md). The 24 names that redirect an agent mid-task.\n9. [Make it yours](./09-make-it-yours.md). Your own mode, `/correct` for repeated mistakes, and how to test a skill change.\n10. [Recipes and pitfalls](./10-recipes-and-pitfalls.md). Prompts to copy and mistakes to skip.\n\nRead the pages in order the first time. After that, each page stands alone.\n\nWhen you're stuck, or can't tell which skill fits, type [`/poteto-help`](../../skills/poteto-help/SKILL.md) with your question:\n\n```text\n/poteto-help which skill should i use to review this branch?\n```\n\nIt answers, hands you a prompt to send, and links the skill or guide page the answer came from. It doesn't start the work, because a pstack run spends real tokens, so you send the prompt when you're ready. It runs only when you type it.\n\n## If you only remember one thing\n\nGive the agent a goal and a way to check it, in your own words:\n\n```text\n/poteto-mode the export writes duplicate rows when a retry lands mid-run. repro first, then fix and verify.\n```\n\nYou don't need to name a playbook or list skills. \"repro first\" and a checkable outcome are all the routing signal `/poteto-mode` needs. It matches the Bug fix playbook, copies the steps into a todo list, and calls the right skills as each step fires.\n\nNext: [Set up pstack](./01-setup.md).\n"
    },
    {
      "id": "01-setup",
      "file": "01-setup.md",
      "number": "01",
      "title": "Set up pstack",
      "markdown": "# Set up pstack\n\nIn this page you install the plugin, pick which models pstack uses, and run your first task. Setup is one command plus a short conversation.\n\n## Install the plugin\n\nIn a Cursor chat, run:\n\n```text\n/add-plugin pstack\n```\n\nCursor confirms the plugin is installed.\n\nIn Claude Code, run `/plugin marketplace add cursor/plugins`, then `/plugin install pstack@cursor-plugins`. Claude Code prefixes plugin commands, so each command in this guide takes a `pstack:` prefix there, such as `/pstack:setup-pstack`, which writes its model rule to `~/.claude/rules/pstack-models.md`. The [Claude Code adapter](../harness/claude-code.md) covers the other differences.\n\n## Pick your models\n\nRun:\n\n```text\n/setup-pstack\n```\n\n[`/setup-pstack`](../../skills/setup-pstack/SKILL.md) detects the models you have access to, asks for a reasoning budget, shows you each role (code delegates, judgment, the review panels), and asks what you want. Answer the questions. It writes `~/.cursor/rules/pstack-models.mdc`, a small rule every pstack skill reads.\n\nThe defaults are the same as the `large` budget. Code, prose, and judgment run on Opus 5.5 at `xhigh` reasoning, and the review panels and swarm workers run at `high`. No role runs above `xhigh`. Outside a review panel, Fable 5.2 runs only when you name it for a task or after two Opus 5.5 runs of the same brief fail their check. `medium` lowers each role one level and `small` lowers it two, and both spend fewer tokens.\n\nYou only override what you care about. A role with no line in the rule keeps the skill's default. To restore a default, delete that role's line. A rerun of `/setup-pstack` keeps any role whose model differs from the default. When a default changes, a rule written before the change still pins the old default until you run `/setup-pstack` again. That run replaces the old defaults it recognizes, tells you which, and keeps your other choices. To drop a pin it does not recognize, delete that role's line or the file first.\n\nYou might be wondering what happens if you use Auto. Set a role to `inherit-parent` or `auto` and pstack omits the subagent `model` field, so the subagent inherits your parent chat model. Both values mean the same thing, and neither is a model slug. For a panel role the value is a list, and one subagent runs per entry, so the list length sets the panel size. Setup also configures `swarm workers`, the default model for every `/swarm` worker unless a race names a model for each arm.\n\n## Accept the verification offers, or don't\n\nAt the end of setup, `/setup-pstack` looks for a way to prove app behavior in your project, either a `verify-*` skill or an existing harness. If it finds neither, it offers once to generate one with [`/create-verification-skill`](../../skills/create-verification-skill/SKILL.md).\n\nSay yes and it writes `.cursor/skills/verify-<app>/`, a project-local skill that teaches agents to drive your app the way a user does. It proves the skill works once before handing it over. Say no and setup moves on. You can run `/create-verification-skill` yourself any time. [Verify and ship](./06-verify-and-ship.md#create-a-project-verification-skill) covers it in depth.\n\nIf you're new to pstack, say yes. An agent that can check its own work keeps going until the check passes. An agent that can't hands every result back to you to check by hand. Of everything in this guide, the verification skill pays off the most.\n\nThen setup offers once to generate a formal verification skill with [`/create-formal-verification-skill`](../../skills/create-formal-verification-skill/SKILL.md), unless the project already has one. Tests check the cases someone thought to write. A formal verification skill checks one key property of your code, such as \"a job never runs twice at once\", in every case within a stated scope. Say yes when your code has concurrency, retries, a state machine, or a parser, where a bug is costly and tests rarely reach the case that breaks. Otherwise say no, and run it later if that changes. [Verify and ship](./06-verify-and-ship.md#prove-a-property-with-a-formal-verification-skill) covers it.\n\nAfter setup, start a new chat. The model rule applies to new sessions.\n\n## Keep the cost in check\n\npstack spends extra tokens on subagents and review panels. That's the price of the rigor. To spend fewer:\n\n- Rerun `/setup-pstack` and pick a smaller reasoning budget or cheaper models. A strong model in the main chat with cheaper, faster models in the code roles is a good split.\n- Set a role to `auto` or `inherit-parent` so it runs on the chat's own model.\n- Shorten a panel list. Each entry runs one subagent.\n- Save `/poteto-mode` for work that needs rigor. A small, obvious edit doesn't.\n\n## Run your first task\n\nPick something real but small, and describe it the way you'd describe it to a colleague:\n\n```text\n/poteto-mode add a --json flag to this command. text output stays byte-identical. verify both.\n```\n\nWatch the todo list. Its first items are the matched playbook's steps copied in, the Feature playbook for this prompt.\n\nFrom here you can type normal follow-ups. To keep `/poteto-mode` on for the whole chat, pick it from the `/` menu with Option+Enter (Mac) or Alt+Enter (Windows) instead of Enter. That makes it a [Custom Mode](https://cursor.com/docs/skills#using-a-skill-as-a-custom-mode), which stays in context on every turn until you exit it. Custom Modes are available in the Agents Window and the CLI. Plain Enter attaches the skill to one message, and it fades as the chat moves on.\n\nNext: [Route work through `/poteto-mode`](./02-poteto-mode.md).\n"
    },
    {
      "id": "02-poteto-mode",
      "file": "02-poteto-mode.md",
      "number": "02",
      "title": "Route work through `/poteto-mode`",
      "markdown": "# Route work through `/poteto-mode`\n\n`/poteto-mode` is the front door. You give it a goal, it matches one of twenty-two playbooks, copies that playbook's steps into the todo list, and calls the other skills as the steps need them. In this page you learn what a good prompt looks like, and how little of one you actually need.\n\n![A dispatcher pulls a switch lever to route robots on rail handcars toward lit gates, under a /poteto-mode departure board listing BUG FIX, FEATURE, and INVESTIGATION.](./images/router.jpg)\n\n## What happens to your prompt\n\n```mermaid\nflowchart TD\n    A[Your prompt] --> B[poteto-mode]\n    B --> C[Read the Principles section]\n    C --> D{Match the task}\n    D -->|Read-only question| E[Investigation]\n    D -->|Defect| F[Bug fix]\n    D -->|New behavior| G[Feature]\n    D -->|Structure only| H[Refactoring]\n    D -->|Measured slowness| I[Perf issue]\n    D -->|Large work or no match| J[figure-it-out]\n    E --> K[Verify and report]\n    F --> K\n    G --> K\n    H --> K\n    I --> K\n    J --> K\n```\n\nThe diagram shows the common routes. There are also playbooks for hillclimbing a metric, diagnosing runtime symptoms and captured traces, prototypes, visual parity, authoring and evaluating skills, autonomous runs, opening a PR, babysitting a PR or stack to merge-ready, shipping a verified stack, running a PR queue or a stack on autopilot, session pickup, pausing safely, multi-phase plans, and worktree cleanup. The [playbook directory](../../skills/poteto-mode/playbooks/) has the full set.\n\n## Say the goal, not the ceremony\n\nYou don't write a spec. You say what's wrong or what you want, plus anything you already know that saves the agent time:\n\n```text\n/poteto-mode users get two notifications after a retry. repro first, then fix and verify.\n```\n\nThat's a Bug fix prompt. \"repro first\" is a real constraint, not politeness, and the playbook honors it. Watch the todo list fill with the Bug fix steps.\n\n## What goes in a prompt\n\nA useful prompt carries up to five things, and each one fits in a sentence:\n\n- **The goal.** Say what's wrong, or what you want.\n- **The done check.** It must be able to pass or fail. \"Make it better\" and \"work on it for an hour\" aren't checks.\n- **The proof you want to see.** Ask for the real command output, a video of the flow, the stored value, or a before-and-after number.\n- **What you already know.** A symptom, a repro step, a log line, or a link saves the agent a search.\n- **The real constraints.** \"repro first\", \"don't change any code yet\", \"zero behavior change\", and \"let me review before proceeding\" each change what the agent does.\n\nHere's one prompt with all five:\n\n```text\n/poteto-mode the csv export drops its last row since yesterday's deploy. failing job id is 4812. repro first, then fix. done means the 60k-row fixture exports every row. show me the row counts before and after.\n```\n\nTwo things are worth leaving out:\n\n- **The how.** Say what to achieve, and leave the agent room to find a better path than the one you'd pick. The same goes for a list of skills, covered in the pitfall below.\n- **Your theory of the cause, at first.** A stated guess narrows the search to wherever you pointed. Let the agent restate the problem before you share your hunch.\n\nFor a noisy report, such as a long thread or a vague bug, make the restatement the first step:\n\n```text\n/poteto-mode read this thread. restate the underlying issue in your own words, in plain english. don't change any code yet.\n```\n\nA misreading shows up in the restatement, before any code exists. Correct it there, and it costs you one message instead of one wrong fix. For the restatement alone, with no playbook, run [`/in-your-own-words`](../../skills/in-your-own-words/SKILL.md). It restates what the agent thinks your goals are and what problem you're trying to solve.\n\nWhen you're unsure whether a prompt is aimed right, run [`/sharpen`](../../skills/sharpen/SKILL.md) on it before you send it:\n\n```text\n/sharpen write a migration guide for the v2 config format.\n```\n\nThe agent says what a top professional would do that you didn't ask for, the rawest material they would start from, the methods and tools they would use, and what other than you or the agent would show the result is right. Then it rewrites your prompt to ask for exactly that, deeper but not bigger. The rewrite asks the agent to prototype any choice an experiment can settle and to recommend an option from what it observed, and it leaves product and preference choices to you. It doesn't do the task. Read the rewrite, then send it, for example with `/poteto-mode`.\n\nWhen you can't name what you're after, run [`/reframe`](../../skills/reframe/SKILL.md) on your own description and files first:\n\n```text\n/reframe the settings page saves some fields right away and others only on submit, and people lose edits.\n```\n\nThe agent gives 8 to 12 expert terms, ranked by how much each would change what you build. Each comes with the part of your description it names, a real project that uses it, with the link checked, and what it lets you ask an agent for. It also borrows terms from 2 or 3 neighboring fields that solved the same problem under other names, and says where each analogy breaks. Then it rewrites your description with the new words. Send the rewrite, or run `/sharpen` on it.\n\n## Follow up short\n\nWhen the conversation already carries the context, the prompt shrinks to almost nothing. All of these are enough:\n\n```text\n/poteto-mode do it\n```\n\n```text\ncontinue\n```\n\n```text\nkeep going until done\n```\n\nShort works because the playbook holds the structure, and a Custom Mode keeps `/poteto-mode` in context on every turn. [Set up pstack](./01-setup.md#run-your-first-task) shows how to start one. Your words carry the intent, and the skill carries the rigor.\n\n## Switch tasks with \"new task\"\n\nA long chat accumulates context from the last task. When you change subjects, say so:\n\n```text\n/poteto-mode new task. figure out why the cache entry survives logout. don't change any code yet.\n```\n\n\"new task\" tells `/poteto-mode` to re-match rather than continue the prior playbook. \"don't change any code yet\" pins this one to Investigation. Without those two phrases, a mode mid-Feature tends to treat your question as the next feature step.\n\n## Give parallel work its own machine\n\nIf you run several agents against one repository on one computer, they will fight over the working tree, the ports, and the build output. The cleanest isolation is a [cloud subagent](https://cursor.com/docs/subagents#cloud-subagents). Each one gets its own VM and branch, so it can install dependencies, run your app, and record video of the result without touching your machine. Type `/in-cloud` before the task, or ask the parent chat to hand work to cloud subagents.\n\nWhen the work has to stay local, ask for a worktree up front:\n\n```text\n/poteto-mode new task. branch off <base> in a fresh worktree, then port the parser change there.\n```\n\nEach task in its own branch and worktree means no agent stomps another's files. Worktrees cost disk and machine resources, so a laptop runs only a handful at once. The [Opening a PR playbook](../../skills/poteto-mode/playbooks/opening-a-pr.md) already works from a worktree for code changes, so mostly you only say this when a specific base or location matters.\n\nWorktrees accumulate. When disk gets tight, ask:\n\n```text\n/poteto-mode what's eating my disk? prune the worktrees that are safe to prune.\n```\n\nThe [Worktree cleanup playbook](../../skills/poteto-mode/playbooks/worktree-cleanup.md) classifies every worktree by merge state, uncommitted work, and which chats still touch it. It deletes only what that evidence clears and pauses for your call on anything holding uncommitted work.\n\n## Leave it running\n\nWhen you step away, say what done means and go:\n\n```text\n/poteto-mode im stepping away. keep going until the migration check reports zero old callers. log your decisions.\n```\n\nWork you'll review later routes through [`/figure-it-out`](../../skills/figure-it-out/SKILL.md), which designs the run's phases and keeps a [`/show-me-your-work`](../../skills/show-me-your-work/SKILL.md) decision log. [Run work while you sleep](./07-overnight.md) covers the full overnight contract.\n\n**Pitfall:** don't enumerate skills in your prompt (\"use /architect, then /arena, then /interrogate...\"). The playbook already sequences them, and a hand-written sequence usually reorders or drops steps the playbook would have kept. Name a skill only when you want to override a specific choice.\n\nRead [`poteto-mode`](../../skills/poteto-mode/SKILL.md) itself for the full routing rules.\n\nNext: [Understand the code](./03-understand.md).\n"
    },
    {
      "id": "03-understand",
      "file": "03-understand.md",
      "number": "03",
      "title": "Understand the code before changing it",
      "markdown": "# Understand the code before changing it\n\nEditing code you don't understand is how subtle regressions ship, and that's as true for the agent as for you. Agents usually fail in one of two ways. They misread what you want, or they don't have the context to do the work right. [What goes in a prompt](./02-poteto-mode.md#what-goes-in-a-prompt) handles the first. This page handles the second.\n\npstack gives you four ways in. `/how` explains what the code does now. `/why` digs up the reasons it's shaped that way. `/teach` blends both into one explanation. `/recall` rebuilds your own recent context on a topic. Each one also makes the agent explain itself in words you can check. That's how you supervise an agent that may know the code better than you do.\n\n![A detective studies a machine blueprint with a magnifying glass while robots fetch case files; the evidence board behind her links clues under /how and /why.](./images/understanding.jpg)\n\n## Start with a read-only investigation\n\nWhen the cause is unclear, ask for findings, not a fix:\n\n```text\n/poteto-mode investigate why background jobs time out every few hours. give me what we know, what data you used, and your best hypotheses. don't change any code yet.\n```\n\n\"don't change any code yet\" routes this to the [Investigation playbook](../../skills/poteto-mode/playbooks/investigation.md). It traces the code, adds `/why` for questions about motivation, and returns a cited explanation. For a choice between options, it returns a recommendation with a trade-offs table. Asking \"what data you used\" makes the agent separate its evidence from its guesses. When the findings point at a fix, start the fix as a new task.\n\n## Trace behavior with `/how`\n\n```text\n/how do we dedupe notifications? is there an n+1 when we look up subscribers?\n```\n\nAsk the question you actually have. [`/how`](../../skills/how/SKILL.md) reads the code and answers at the level of a senior engineer onboarding you onto the subsystem, with the runtime flow, the key types, and the non-obvious parts. It starts one read-only subagent that explores the code and writes the explanation.\n\n## Dig up history with `/why`\n\n```text\n/why was the retry limit set to five? does the reason still hold?\n```\n\n[`/why`](../../skills/why/SKILL.md) answers from the record, not the code. It reads the commits and PR discussions that introduced the code and each later change, and looks at other sources when that trail is thin. The answer cites what the authors wrote, marks the agent's own inferences as inferences, and says what the record does not answer, because \"nobody wrote down why\" is itself an answer.\n\nThe two compose naturally. `do why first then how` is a good prompt when you suspect the history explains the mess.\n\n## Actually understand it with `/teach`\n\n```text\n/teach me how this PR changes retries. convince me it fixes the cause and not the symptom.\n```\n\n[`/teach`](../../skills/teach/SKILL.md) is for when a summary isn't enough. It runs `/how` and `/why`, for a small change maybe just one of them, and weaves the findings into a plain explanation that builds up diagram by diagram. The \"convince me\" framing is worth reusing. It turns the explanation into an argument you can test instead of a tour.\n\nIt works on the agent's own choices too:\n\n```text\n/teach me why you implemented it this way and not with a queue. what did you trade off, and why?\n```\n\nTeaching helps the agent as much as you. An agent that has to explain its work must read the code and back each claim with evidence, instead of stating it confidently and moving on.\n\n## Rebuild your own context with `/recall`\n\n```text\n/recall catch me up on the export work from last week\n```\n\n[`/recall`](../../skills/recall/SKILL.md) mines your own recent chats plus the shared record (issues, prior fixes, errors still firing) and hands back a brief on where things stand and what's next. Your old chats hold context that a fresh agent lacks, so start new work on an old topic by loading it first, then hand over the new input:\n\n```text\n/recall my work on the virtualized list from yesterday, then read this bug report.\n```\n\nIf you want to resume one specific chat, that's the Session pickup playbook below, not `/recall`.\n\n## Take over prior work with Session pickup\n\nWhen another agent (or you, last week) left a branch mid-flight:\n\n```text\n/poteto-mode take over this branch. read the decision log, figure out what's done, and continue from there. don't redo finished work.\n```\n\nThe [Session pickup playbook](../../skills/poteto-mode/playbooks/session-pickup.md) treats the prior trail as authoritative. It reconstructs the branch state and decisions, names the resume point, and verifies inherited claims against the original goal instead of re-deriving everything from scratch.\n\n**Pitfall:** don't skip this page's skills because \"the agent will read the code anyway.\" An agent that starts editing without a traced model tends to fix the symptom at the first plausible spot. `/how` first is cheaper than the second bug.\n\nNext: [Design the change](./04-design.md).\n"
    },
    {
      "id": "04-design",
      "file": "04-design.md",
      "number": "04",
      "title": "Design before you write code",
      "markdown": "# Design before you write code\n\nOne attempt at a hard design locks in the first shape the model thought of. `/architect` settles types and boundaries before implementation. `/arena` runs several attempts at the same brief and merges the best parts. `/interrogate` has other models try to break the result. When the job is coverage rather than design synthesis, `/swarm` fans out slices or races and aggregates their results.\n\nThe two most common design mistakes are taking the agent's first design and polishing a plan that no code has tested. This page fixes both. You plan through code. Prototypes answer the open questions, a README or tutorial sets the target, and the written plan comes last.\n\n![Three robots draft competing bridge models at their own tables under /architect, /arena, and /interrogate panels, while a judge robot with a clipboard inspects skeptically.](./images/design.jpg)\n\n## Settle the shape with `/architect`\n\n```text\n/architect design the import pipeline before writing any code. i care most about how callers use it.\n```\n\n[`/architect`](../../skills/architect/SKILL.md) traces every system the change touches first. Then it sketches two different shapes, each with types, signatures, and module boundaries, and picks the one where each piece of state has one owner, each task has one way to do it, and callers need to know least. For a large or contested design, it runs `/arena` instead of sketching alone. If you want to see the design before any code, say so in the prompt.\n\nThe design isn't sacred once code starts. If the same workaround keeps coming back, `/architect` redesigns instead of patching around it.\n\n## Fan out attempts with `/arena`\n\n```text\n/arena take my prompt to the arena verbatim. i want to compare their proposals with yours.\n```\n\n[`/arena`](../../skills/arena/SKILL.md) is the general tool underneath. N subagents attempt the same design or code brief in parallel, each writing to its own worktree or directory. A read-only judge from a different model vendor scores every candidate against a rubric. When no model from another vendor can run, the coordinator skips the judge and picks the base itself. The coordinator reads each candidate end to end, picks a base, grafts in the best ideas from the losers, and verifies the result.\n\n```mermaid\nflowchart LR\n    A[One task] --> B[Configured panel]\n    B --> C[Candidate 1]\n    B --> D[Candidate 2]\n    B --> E[Candidate N]\n    C --> F[Cross-judge]\n    D --> F\n    E --> F\n    F --> G[Pick a base]\n    G --> H[Graft the best parts]\n    H --> I[Verify]\n```\n\nThe panel comes from your [`/setup-pstack`](../../skills/setup-pstack/SKILL.md) configuration, and you can adjust it per task. Ask for more candidates when the decision matters, fewer when it doesn't:\n\n```text\n/arena this, 5 candidates. the cache key format is expensive to change later.\n```\n\n## Cover slices and races with `/swarm`\n\n```text\n/swarm check every package under packages/ against its check.sh. one worker per package. one report.\n```\n\n[`/swarm`](../../skills/swarm/SKILL.md) fans N workers across independent slices, coverage matrices, gauntlet lanes, exploration partitions, or declared race arms. Each worker gets its own scope and check, then reports `PASS`, `ISSUES`, or `BLOCKED`. The parent waits for the workers and returns one compact report with any gaps or dropouts.\n\nReach for it when parallelism buys coverage or lets independent checks race. `/arena` gives every worker the same design or code brief, then picks a base and grafts the best parts. `/swarm` covers slices or runs a race with a selection rule declared up front. It does not use the base-selection and grafting ceremony.\n\n## Break it with `/interrogate`\n\n```text\n/interrogate the whole branch, but skeptically. no nitpicks unless it's an actual bug or regression.\n```\n\n[`/interrogate`](../../skills/interrogate/SKILL.md) gives the change and its intent to adversaries on the configured models, and each tries to break it with a run against the real code. Adversaries find different failures. A finding survives only when rerunning its command shows a failure that breaks the intent. The report lists every verified finding with the adversaries that found it, then what each adversary dropped and why, and applies nothing.\n\nRead the Dropped list too. You can override the verdict.\n\n## Prototype instead of debating\n\nNever take the first design. Ask for a few, and pick from evidence you can see:\n\n```text\n/poteto-mode prototype a few options for the new dropdown menu. take screenshots or videos for me to compare.\n```\n\nThe [Prototype playbook](../../skills/poteto-mode/playbooks/prototype.md) builds throwaway sketches in a scratch directory, puts the variants behind one switcher, drives each one, and captures screenshots or timings. It also works for behavior and algorithms, not just UI. Prototypes are planning with code. They let the agent answer its own open questions by running something instead of asking you, and they leave room for an option you wouldn't have thought of.\n\nThe same idea scales up to a real design. Pair `/architect` with prototypes and keep a review gate:\n\n```text\n/poteto-mode we need rate limiting for external webhooks. /architect it first, and answer open questions with prototypes. let me review before proceeding.\n```\n\nDon't spend adversaries on an abstract plan. `/interrogate` drops every finding a run does not prove, so a plan with no code behind it gives them little to break. Let prototypes settle the questions, then review what got built.\n\n## Write the README first for shared code\n\nFor a package or API that other code will use, start with the doc a user would read:\n\n```text\n/poteto-mode write a tutorial for how i would use the new config package first. then /teach me why it beats the current one.\n```\n\nWriting the tutorial first forces the caller's view. You describe the API to a hypothetical user and work back to the implementation. The doc also becomes a concrete target the agent checks its own work against. Name [`/technical-writing`](../../skills/technical-writing/SKILL.md) when the doc itself matters, so a tutorial stays a tutorial instead of drifting into reference and explanation at once.\n\n## Plan after the design settles\n\npstack has no planning skill, on purpose. When you do want a written plan, ask for it once the design is settled:\n\n```text\n/poteto-mode turn this design into a plan. small verifiable PRs, each with its own verification steps.\n```\n\nThe [Multi-phase plan playbook](../../skills/poteto-mode/playbooks/multi-phase-plan.md) settles any remaining open questions by prototype, then writes one section per PR, each ending in proof that the change works. A passing test suite alone doesn't count as that proof. The plan is the deliverable. The playbook doesn't implement it, and execution starts only when you say go.\n\nFor a migration, state the bar in the prompt:\n\n```text\n/poteto-mode plan the migration of our ui library to the new styling system. small verifiable PRs, each with visual regression checks. the result must match the original exactly, bugs included.\n```\n\n\"bugs included\" keeps the migration from quietly fixing things on the way, which would make the old and new output impossible to compare. For a project that spans many days, you can commit the plan to the repo for a while so other agents see the work in progress. Delete it when the work lands.\n\n## How much design work does a task deserve?\n\nYou might be wondering whether every change needs this. No. Most changes need none of it. A rough ladder:\n\n- A small, finished change you're unsure about needs `/interrogate` alone.\n- A change that crosses function boundaries or moves ownership earns `/architect`, which brings `/arena` with it when the design is large or contested.\n- A standalone decision where independent attempts would help, like naming, formats, or an algorithm, is `/arena` directly.\n- A coverage matrix, set of parallel checks, or race with declared arms is `/swarm`.\n- An open question you could answer by running something, like a layout, a timing, or an approach, gets a prototype, not a debate.\n- A contested design that's expensive to reverse gets `/architect`, then `/interrogate` before shipping.\n- Work that spans several PRs gets a plan, written after the design settles.\n\n`/poteto-mode` already applies this ladder. Boundary-crossing work triggers `/architect` on its own, so you reach for these directly mainly when you want more or less scrutiny than the default.\n\nNext: [Build and clean the change](./05-build-and-clean.md).\n"
    },
    {
      "id": "05-build-and-clean",
      "file": "05-build-and-clean.md",
      "number": "05",
      "title": "Build the change and clean the diff",
      "markdown": "# Build the change and clean the diff\n\nThe build playbooks share one discipline. Say what you observed, and let the playbook demand the evidence. This page shows what to put in the prompt for each common build task, then the cleanup habit that keeps diffs reviewable.\n\n## Prompt each build playbook with what you know\n\nA bug prompt states the symptom and asks for a reproduction first:\n\n```text\n/poteto-mode this command emits two records after a retry. repro first, then fix and verify.\n```\n\nA feature prompt states the behavior and what must not change:\n\n```text\n/poteto-mode add a --json flag. text output stays byte-identical. verify both forms.\n```\n\nA refactoring prompt pins behavior before structure moves:\n\n```text\n/poteto-mode move parsing into one module, zero behavior change. record the current output first and prove it's unchanged after.\n```\n\nA perf prompt states the measurement, not an impression:\n\n```text\n/poteto-mode startup takes 1.8s on this fixture. trace it, fix the measured cause, show me before and after.\n```\n\nEach of these routes to its playbook ([Bug fix](../../skills/poteto-mode/playbooks/bug-fix.md), [Feature](../../skills/poteto-mode/playbooks/feature.md), [Refactoring](../../skills/poteto-mode/playbooks/refactoring.md), [Perf issue](../../skills/poteto-mode/playbooks/perf-issue.md)), and the playbook supplies the steps you didn't type: reproduce before fixing, name the data shape before implementing, pin behavior before restructuring, profile before optimizing.\n\nFor sustained improvement of one number, there's the [Hillclimb playbook](../../skills/poteto-mode/playbooks/hillclimb.md). Give it the metric, a target, and a floor on attempts, and it loops one hypothesis at a time with a frozen measurement harness. It keeps wins and reverts everything else.\n\nBoth perf playbooks run [`/benchmark-checklist`](../../skills/benchmark-checklist/SKILL.md) on their numbers. Perf issue vets its baseline and every number after it, and Hillclimb vets its harness before freezing it. [Verify and ship](./06-verify-and-ship.md#vet-a-measured-number-with-benchmark-checklist) shows when to type it yourself.\n\nSometimes you want the cause before any fix. For a live symptom, such as a leak, an idle CPU spin, or a visual glitch, the [Runtime forensics playbook](../../skills/poteto-mode/playbooks/runtime-forensics.md) instruments the running process. For a profile you already captured, the [Trace forensics playbook](../../skills/poteto-mode/playbooks/trace-forensics.md) reads the artifact and maps the hot frame to source. Both return a diagnosis, not a fix:\n\n```text\n/poteto-mode here's a cpuprofile from the slow startup. tell me where the time goes and which source lines own it. no fix yet.\n```\n\n## Write the failing test first with `/tdd`\n\nWhen a bug has a cheap local test path, the whole prompt can be two words:\n\n```text\n/tdd implement\n```\n\nIn context, that's enough. [`/tdd`](../../skills/tdd/SKILL.md) writes the smallest test that fails for the intended reason, then the fix, then reruns the test. If a test would need broad harness setup or brittle mocks, the skill says so and uses the closest executable check instead. Don't force a test where a real command is stronger evidence.\n\n## Load the TypeScript rules by name\n\n[`typescript-best-practices`](../../skills/typescript-best-practices/SKILL.md) turns the type-system principles into concrete rules: discriminated unions, `unknown` at boundaries, exhaustive variants, schema-derived types. It doesn't load on its own, so type `/typescript-best-practices` when a task touches `.ts` or `.tsx` files.\n\n## Clean before you commit\n\nThe [Opening a PR playbook](../../skills/poteto-mode/playbooks/opening-a-pr.md) runs `/deslop` on the diff before each commit, and poteto-mode applies [`/unslop`](../../skills/unslop/SKILL.md) to the PR description and commit bodies. `/deslop` ships in the `cursor-team-kit` plugin, not in pstack. If you don't have it, ask for the same outcome in plain words: remove narrating comments, unsupported guards, dead compatibility paths, and unrelated edits.\n\nFor prose, `/unslop` takes a target and any extra rules you have:\n\n```text\n/unslop the readme changes, no emdashes\n```\n\nYou'll develop your own shorthand. The skill reads intent fine from terse prompts like `unslop that, tighten it`.\n\n## Strip the comments with `/no-comments`\n\nComments need their own pass, and not from the agent that wrote them. An author defends its comments the way you'd defend yours. So before review, hand them to fresh eyes:\n\n```text\n/no-comments the diff\n```\n\n[`/no-comments`](../../skills/no-comments/SKILL.md) spawns [Comment Sicko](../../agents/comment-sicko.md), a read-only reviewer with a short keep list: license headers, doc comments on a public API, links that explain what code can't, behavior forced by an external dependency you can't reshape. Everything else goes. A surprise in your own code gets no such pass. The comment comes back as a refactor flag, and `/no-comments` fixes the flags it accepts at the root cause. When a comment claims a constraint, \"do not remove\", the skill offers to encode the claim as a type, test, or lint. Either way, the comment comes out.\n\nThe division of labor is worth keeping straight. `/deslop` cleans slop out of the code, `/unslop` cleans it out of prose, and `/no-comments` hands the comments to a reviewer who didn't write them.\n\n**Pitfall:** cleanup is not optional polish. A diff with narrating comments and defensive dead weight reads as unfinished to reviewers, and the extra code is where the next bug hides. If the diff feels padded, say `deslop it` before you commit, not after review calls it out.\n\nNext: [Verify and ship](./06-verify-and-ship.md).\n"
    },
    {
      "id": "06-verify-and-ship",
      "file": "06-verify-and-ship.md",
      "number": "06",
      "title": "Verify the result and open a PR",
      "markdown": "# Verify the result and open a PR\n\n\"It compiles\" is not evidence. The [Prove It Works principle](../../skills/principle-prove-it-works/SKILL.md) makes the agent check the real artifact before it reports success, and your job is to make \"the real artifact\" checkable. This page covers stating a finish condition, vetting a measured number, generating a verification skill for your app, formally verifying a property tests rarely reach, opening the PR, and driving it to merged.\n\nVerification is the slowest step in most agent work, because it's the step that usually waits on a human. Make the agent able to do it, and you stop being the bottleneck. Skip it, and running more agents only gets you more unchecked work to review.\n\n![A prototype plane flies a real test course while she times it with a stopwatch and robots film and checklist the run; the terminal reads verify: pass, evidence: captured.](./images/verification.jpg)\n\n## State the finish condition up front\n\nPut what done means in the first prompt, in whatever words fit:\n\n```text\n/poteto-mode add json output to this command. text output stays byte-identical, the json parses, both run against the sample project. show me the evidence.\n```\n\nNow the agent has three checks it can run, not a mood to satisfy. When the reply comes back, it should carry the exact commands and outputs. If a check couldn't run, a good reply says \"inconclusive\". A confident reply without evidence is a warning sign.\n\nMatch the check to the change:\n\n- A CLI change runs the real command.\n- A UI change walks the changed flow in the running app. When it must match a reference pixel for pixel, the [Visual parity playbook](../../skills/poteto-mode/playbooks/visual-parity.md) diffs screenshots against a frozen baseline instead of judging by eye.\n- A parser or migration replays a saved input.\n- A perf change compares before and after profiles.\n- A storage change reads back the written value.\n\nAsk for the proof as an artifact you can inspect yourself: the failing test and then the passing one, a before-and-after video, the trace, the screenshot. If the fix already merged, ask for the same check again on main. An artifact beats a plausible explanation, because you can challenge it without replaying the whole run.\n\nFor a small diff you don't fully trust, [`/blast-radius`](../../skills/blast-radius/SKILL.md) finds what it could break elsewhere. It finds the one fact that makes the change safe and proves that fact by running code, not by arguing for it.\n\n## Vet a measured number with `/benchmark-checklist`\n\nA before-and-after number is the easiest evidence to get wrong by accident. A warm cache, a debug build on one side, or work that never ran inside the timed region can each produce a convincing speedup. Before you report or act on a number, type:\n\n```text\n/benchmark-checklist vet the export speedup before it goes in the pr\n```\n\n[`/benchmark-checklist`](../../skills/benchmark-checklist/SKILL.md) asks seven questions and wants evidence from a run for each:\n\n1. What limits the number, and why isn't it double?\n2. Did every side run tuned the way production runs?\n3. Does the result break a physical limit, like disk bandwidth or core count?\n4. Did anything error or return wrong output?\n5. Does it reproduce over alternating runs, with a median and a range?\n6. Does it matter end to end, on the path a user waits on?\n7. Did the work actually happen inside the timed region?\n\nThe verdict comes back as faster, slower, no measurable difference, or inconclusive, with the run count, range, and limiter. It says inconclusive when it can't name the limiter or a side ran untuned. `/poteto-mode` already runs the checklist inside the Perf issue and Hillclimb playbooks, so you type it yourself when you measured something outside them, or when someone else's number looks too good. It's the working form of the [Explain the Number principle](../../skills/principle-explain-the-number/SKILL.md).\n\n## Create a project verification skill\n\nThe UI bullet above hides a real requirement. The agent needs a scripted way to drive your app. If your project has one, great. If not, run:\n\n```text\n/create-verification-skill\n```\n\n[`/create-verification-skill`](../../skills/create-verification-skill/SKILL.md) interviews the repository, not you. It works out what a user touches, how the app launches locally, what can drive it (an existing harness first, otherwise browser and CDP, a PTY, or plain HTTP), what evidence proves behavior, and whether two instances can run side by side. It asks you only what the code can't answer.\n\nIt writes `.cursor/skills/verify-<app>/`, agent-facing instructions with exact Launch, Doctor, Drive, Evidence, and Cleanup sections, a Helpers section for any script it ships, plus a feature map under `features/` that indexes what the app does and what result proves each feature works. The skill ships a [worked feature-map example](../../skills/create-verification-skill/references/feature-map-example/) with a README index and one file per feature using the four required H2s. Before handing it over, the generator proves the skill once end to end: launch, doctor check, drive one feature, capture evidence, clean up, then confirm the evidence survived the cleanup. If that proof fails, don't use the output.\n\nFrom then on, \"verify it in the app\" is a step any agent can execute, in this repo, with no setup conversation. Name it in the prompt when you want the proof in a specific form:\n\n```text\n/poteto-mode build the bulk-archive action. use /verify-<app> to verify your changes and show me a video and screenshots as proof.\n```\n\n```text\n/poteto-mode repro this with /verify-<app>. if it repros on main, fix it and show me a video as proof.\n```\n\nOnce the verify skill works, a [`/swarm`](../../skills/swarm/SKILL.md) can split a full pass by feature-map entry and aggregate the results. A swarm of verifiers also confirms a perf win over a big enough sample, or fuzzes the app for regressions before a PR ships.\n\nTreat the verification skill as infrastructure, not a one-off. Commit it, so every person and every agent on the team drives the app the same way. Then [build the lever](../../skills/principle-build-the-lever/SKILL.md). When agents keep writing throwaway scripts to click through the app, ask for a small control CLI that the skill calls instead. Agents spend fewer tokens, and every run becomes repeatable. A CLI that agents use well has these traits:\n\n- A few composable commands, each doing real work, rather than many thin ones.\n- A `--dry-run` option on anything destructive.\n- Subcommands that reveal features gradually instead of all at once.\n- Error messages that say what to do instead.\n- Rich `--help` text.\n- Machine-readable output, such as JSON.\n\nWhile you're there, make the dev setup repeatable too: seeded data, test users, and one command that brings the environment up the same way every time.\n\n## Keep the verification skill honest\n\nApps change, and feature maps go out of date. Run this at least once a day, ideally from a scheduled automation so nobody has to remember:\n\n```text\n/maintain-verification-skill\n```\n\n[`/maintain-verification-skill`](../../skills/maintain-verification-skill/SKILL.md) audits the generated skill: one read-only source reader per feature in parallel, then one live pass that drives every mapped feature. It ends in exactly one of three outcomes. `clean` means full coverage and nothing to ship. `changed` means one PR of proven corrections, confined to the verification skill's own directory. `blocked` names the blocker. It never edits product code. If the live pass catches a product regression, it reports the regression instead of hiding it with a doc edit.\n\n## Prove a property with a formal verification skill\n\nA verification skill proves the paths you drive. Some bugs live on paths nobody drives: two retries that overlap, a lock that expires mid-write, a state change that arrives out of order. Tests rarely reach those cases. For code where such a bug is costly, run:\n\n```text\n/create-formal-verification-skill\n```\n\n[`/create-formal-verification-skill`](../../skills/create-formal-verification-skill/SKILL.md) picks the target from the code: a promise the code makes, where a break harms users and tests rarely reach the case that breaks it. It picks the strongest target, not the easiest to verify. Name an area or a bug to start there instead:\n\n```text\n/create-formal-verification-skill the job lease and retry logic. a job must never run twice at once.\n```\n\nThe question picks the tool. Whether events can happen in a bad order suits a model checker over a small model of the design, and TLA+ is the default for that in any language. Whether the code behaves for every input suits a verifier that runs on the code. If no verifier runs on your language, the agent says so and tests the real code with generated inputs, not a hand-written model of the function. A property that must hold at every size can need a proof. The agent tells you which tool it chose and why.\n\nIt verifies one property and shows that property failing on a broken variant of the code, because a check you've never seen fail proves nothing. When the current code already breaks the property, you get the counterexample as a short sequence of steps in your code's terms. The property stays as stated, so the finding stays a finding. Product code doesn't change unless you ask.\n\nIt writes a project-local skill that tells the next agent whether a change touches the verified code, how to run the check with one command, and how to tell a real bug from a modeling error. Before handing it over, the generator follows that skill once on a scratch change that breaks the property, and the check must catch it. The handoff says what was verified, with which tool and bounds, what the check found, and what it doesn't cover. A pass covers the model or the bound, not the whole system.\n\nThe skill also records which code each check covers and the commit where the check last matched it. Merges and refactors that skip the skill can leave the check passing on a description of code that's gone. After them, run [`/maintain-formal-verification-skill`](../../skills/maintain-formal-verification-skill/SKILL.md). It updates the verification from the code, reruns it, shows that each updated check can still fail, and tells you whether each failure is drift in the verification or a bug in the code.\n\n## Show the behavior as a statechart\n\nA counterexample in model terms convinces you. The PM or designer who owns the behavior needs to see it in their terms. Run:\n\n```text\n/statechart what the user sees when they edit a note offline\n```\n\n[`/statechart`](../../skills/statechart/SKILL.md) draws a Mermaid statechart of what the user sees, generated from a TLA+ model, so the picture and the checked model can't drift apart. The reader's rules (\"you never see Synced while you're offline\") become invariants. The chart marks each state that breaks a rule, and the report gives the shortest path to it in the reader's words. Before the hand-off, the agent reproduces each bug path in the real code, so a modeling error doesn't reach the reader as a bug. It also compiles a Lean 4 proof into a lemma dependency flowchart and proof tree, flagging unproven gaps, failing steps, native code, and custom axioms.\n\n## Open the PR\n\n```text\n/poteto-mode open the pr. small ordered commits, evidence in the description.\n```\n\nThe [Opening a PR playbook](../../skills/poteto-mode/playbooks/opening-a-pr.md) works from a worktree, rebases the work into small landable commits, cleans the diff, writes a one-minute briefing as the body, and opens the PR ready. Stacked follow-ups beat a growing branch.\n\n## Drive the PR to merge-ready with Babysit\n\nAn open PR starts collecting blockers immediately. Checks fail, reviewers comment, trunk moves. Hand that churn to the [Babysit playbook](../../skills/poteto-mode/playbooks/babysit.md):\n\n```text\n/poteto-mode babysit this pr. get it green.\n```\n\nBabysit watches the PR, with a bundled watcher on GitHub or the Origin CLI when it's available, and takes blockers in order: conflicts, then review threads, then CI. It never rebases or force-pushes. A conflict or a stale base comes back to you with the branch that needs the rebase. The comment triage is skeptical, because humans and bots file real catches and noise in the same list. A real finding gets a fix, and noise gets dismissed with the disproof posted on the thread. When all you want is status, ask smaller and Babysit answers without starting the loop:\n\n```text\n/poteto-mode check on pr 123. anything outstanding?\n```\n\nBabysit stops at merge-ready. It never merges, even with everything green, because merging is a different decision.\n\n## Land the stack with Shipping\n\nGreen is not the same as safe. When you're ready to land, say so:\n\n```text\n/poteto-mode land the stack.\n```\n\nThe [Shipping playbook](../../skills/poteto-mode/playbooks/shipping.md) verifies each PR independently before it arms anything. One fresh agent per PR proves the behavior live, and the agent that judges a change is never the one that wrote it. Then Shipping lands only the contiguous verified run from the bottom, one PR at a time through GitHub by default or Origin when its CLI is available, and reports the first PR that breaks the chain. A verified PR sitting above an unverified one waits, because merging it would pull the gap in underneath.\n\nNext: [Run work while you sleep](./07-overnight.md).\n"
    },
    {
      "id": "07-overnight",
      "file": "07-overnight.md",
      "number": "07",
      "title": "Run work while you sleep",
      "markdown": "# Run work while you sleep\n\nThis is the payoff for everything before it. An agent you can trust to verify its own work is an agent you can leave alone with a hard task. What makes that safe isn't hope. It's a checkable finish condition, an isolated worktree or cloud agent, and a decision log you audit in the morning.\n\n![She waves goodnight from the door while robots keep the factory running, one updating a DECISION LOG wall board under a BUILD LOOP ACTIVE sign.](./images/overnight.jpg)\n\n## Earn the trust before the loop\n\nA loop you don't trust just produces unchecked work faster, and the mess compounds with every iteration. Before you leave one running, check that it has earned it:\n\n- You've done the task once by hand, or watched an agent do it, so you know what good looks like.\n- The agent has the tools and signals you'd use yourself: the verification skill, the profiler, the logs.\n- Every stage proves its work and can stop the line when the work misses the bar.\n- You've read a few transcripts and turned the repeated failures into tools, skills, or checks.\n\nMake the loop autonomous only after all four hold. Until then, run it while you watch.\n\n## The overnight contract\n\nA good handoff has the goal, the finish condition, permissions, and an escape hatch. It doesn't need to be long:\n\n```text\n/poteto-mode im going to bed. migrate every caller to the new parser in a fresh worktree off <base>.\ndone means zero old callers, all parser fixtures pass, old api deleted.\nkeep a decision log. don't ask me before committing.\n/loop until done. if you're truly stuck after a few hours, stop and write up why.\n```\n\nWalk through what each line buys you:\n\n- \"im going to bed\" is a session override. The agent stops asking and keeps going.\n- \"done means...\" turns the goal into checks every iteration can run.\n- \"fresh worktree off `<base>`\" keeps the run from colliding with anything else you have open.\n- \"don't ask me before committing\" pre-answers the permission the agent would otherwise block on.\n- `/loop` is Cursor's built-in wake mechanism, not a pstack skill. The [Autonomous run playbook](../../skills/poteto-mode/playbooks/autonomous-run.md) uses it to re-check the finish condition on events or a heartbeat.\n- The escape hatch lets it stop at a genuine dead end and write up why, which beats eight hours of creative goal reinterpretation.\n\nBecause you'll review this work after stepping away, `/poteto-mode` routes it through [`/figure-it-out`](../../skills/figure-it-out/SKILL.md), which designs the run's phases before any code and wires in the decision log.\n\nTo stop a run on purpose, tell the agent to pause, or that you're about to go offline or restart Cursor. The [Pause safely playbook](../../skills/poteto-mode/playbooks/pause-safely.md) finishes or backs out of the current step, commits a work-in-progress checkpoint, and writes a resume note. A fresh chat picks the work up from that note through the Session pickup playbook. Saying \"keep going\" never triggers a pause.\n\n## What the loop does all night\n\n```mermaid\nflowchart TD\n    A[Check the finish condition] --> B[Make the smallest justified change]\n    B --> C[Verify against the real artifact]\n    C --> D{Progress?}\n    D -->|Yes| E[Commit]\n    D -->|No| F[Discard]\n    E --> G[Log one decision row]\n    F --> G\n    G --> A\n```\n\nOne change, one check, one log row, every iteration. Changes that didn't help get discarded, not left to ride. A plateau means pivot, not stop, and the finish condition never quietly relaxes to declare victory.\n\n## The morning audit\n\n[`/show-me-your-work`](../../skills/show-me-your-work/SKILL.md) is what makes the run reviewable. Each row records the time, phase, decision, reason, an evidence pointer, and the result, in a TSV at `decisions.tsv` (or `.audit/<task-slug>.tsv` when several runs share a directory). It stays local by default. Commit it when the work is ambitious enough that a reviewer needs the trail to trust the result.\n\nWhen you're back, ask for the run in review form:\n\n```text\n/show-me-your-work catch me up on what you did last night\n```\n\nBefore the skill hands back its summary, it spawns a reviewer on a different model family to read the trail and the transcript, and the reply ends with an Attention section listing what deserves your scrutiny. Read that section first, then the log rows it points at. You're auditing decisions, not re-reading the whole night.\n\nFor a quick status instead of an audit, run [`/ketchup`](../../skills/ketchup/SKILL.md) in the chat that ran the work. It reads only, and tells you in plain words what changed since your last message, with the screenshots and small diagrams the work produced. Then it lists each call waiting on you, such as a merge, an approval, or a choice between options, with its pick, the evidence, and the risk, so you can decide from the reply alone.\n\n## When the night holds a queue, not a task\n\nThe contract above drives one task to one finish condition. Some nights hold more, a queue of independent changes or a whole program. Two playbooks and one skill scale the same trust up.\n\n[Autopilot-full](../../skills/poteto-mode/playbooks/autopilot-full.md) runs a queue of independent PRs to merged. Each PR gets one owner agent that carries it from build through merge, and no owner merges on its own verdict. A swarm of fresh verifiers checks the owner's code-ready head. A later rebase or minor fix gets one fresh verifier, and only new behavior or a large new diff calls the full swarm again. Only a clean verdict on the patch that merges authorizes the merge:\n\n```text\n/poteto-mode full autopilot on this queue. each item is independent. i want them merged by morning.\n```\n\n[Autopilot-stack](../../skills/poteto-mode/playbooks/autopilot-stack.md) is Autopilot-full without the merge. You wake up to verified PRs, each with its verdict, and you review and land them yourself. A PR stacks only on a PR it builds on. Pick it over Autopilot-full when you want your own eyes on the work before anything merges:\n\n```text\n/poteto-mode autopilot these five changes, but don't merge. i'll land them in the morning.\n```\n\nA whole program, such as a migration across many packages, has no playbook of its own. `/poteto-mode` routes large or cross-cutting work to [`/figure-it-out`](../../skills/figure-it-out/SKILL.md), which designs one rigorous run for it:\n\n```text\n/poteto-mode migrate every package to the new store. own it until each one is converted and merged. i'll check in twice a day.\n```\n\n## Run many projects in parallel\n\nA [Cursor Project](https://cursor.com/blog/projects) gives one coordinator agent a persistent thread. The coordinator doesn't write code. It directs subagents, which run in the cloud by default, so the work continues when your laptop is closed. Start your prompts to the coordinator with `/poteto-mode`, and the subagents it spawns follow the playbooks. Each agent it starts reads [`worker.md`](../../skills/poteto-mode/worker.md) first, so workers hold to the kickoff's bar, decide reversible calls instead of asking you, and open PRs ready for review.\n\nA few habits help:\n\n- Give each body of work its own Project, such as a feature, a migration, a perf push, or a tech-debt cleanup. Several can run side by side.\n- Drag related chats into the Project, finished ones included. They become context for every agent in it.\n- Give each PR a verification swarm before it merges, and let Autopilot-stack or Autopilot-full carry the queue.\n- Ask the coordinator for a plan backed by data, and have it answer open questions with prototypes before it asks you.\n\nOne prompt can carry a whole Project, from research through execution:\n\n```text\n/poteto-mode refactor this repo so its architecture is more agent friendly. use /correct and /architect on past commits and review comments to find the mistakes agents make most here. use /recall for context from past chats. answer open questions with prototypes instead of asking me. come back with a plan backed by real data. once i approve it, run it with autopilot-stack or autopilot-full, and ask me which.\n```\n\n## Let loops start themselves\n\nEvery loop above still waits for you to start it. A scheduled or event-driven automation removes that step. Software maintenance splits into stages that suit this well: triage a report, reproduce it, fix it, verify the fix. Two rules keep such a line trustworthy:\n\n- Every stage can stop the line. Triage can decide the report is expected behavior, repro can fail to reproduce it, and the fixer can judge the change too risky. Each of those outcomes is useful, because it keeps bad work from reaching the next stage, where it costs more to undo.\n- Every stage hands over evidence. Repro attaches screenshots and video of the broken state, and the fix attaches before-and-after proof. A human can then check that the agent fixed the right thing before reading a line of code.\n\npstack ships this as a dormant [automation pack](../../automations/benny/README.md) for Slack issue reports. One automation triages each report. The other reproduces confirmed bugs and may prepare a small draft fix. Point an agent at its [`FOR_AGENTS.md`](../../automations/benny/FOR_AGENTS.md) and name the target repository to set it up.\n\n**Pitfall:** a duration is not a finish condition. \"work on this for 4 hours\" gives the agent nothing to check, and you'll wake up to four hours of motion instead of a result. Give `/loop` a predicate that can pass or fail.\n\nNext: [Steer with principle names](./08-principles.md).\n"
    },
    {
      "id": "08-principles",
      "file": "08-principles.md",
      "number": "08",
      "title": "Steer with principle names",
      "markdown": "# Steer with principle names\n\npstack ships 24 principles as individual skills. `/poteto-mode` reads their index at the start of every multi-step task, applies the ones the task triggers, and names each applied principle in its reply along with the decision it changed.\n\nYou don't invoke principles. You use their names to steer. Each name points at a complete rule the agent has already read, so one phrase redirects the work more precisely than a paragraph of instructions.\n\n## Steering in practice\n\nSay the agent is about to bolt a new adapter onto three existing ones:\n\n```text\nuse subtract before you add. delete the obsolete adapters first, then design what's left.\n```\n\nSay it claims success because the build passed:\n\n```text\napply prove it works. run the real import flow and show me the written records.\n```\n\nSay two parallel attempts are about to write to the same branch:\n\n```text\nseparate before serializing shared state. give each attempt its own worktree, no locks.\n```\n\nEach phrase lands because the rule behind it is specific. The agent still has to say, in its reply, which decision the rule changed. A principle citation with no decision behind it means the agent named the rule without applying it.\n\n## The 24, briefly\n\nThe core principles decide how much to build and when to rethink the design:\n\n- [Laziness Protocol](../../skills/principle-laziness-protocol/SKILL.md) prefers deletion and the smallest change that solves the problem.\n- [Foundational Thinking](../../skills/principle-foundational-thinking/SKILL.md) chooses the core data structures before writing logic.\n- [Redesign from First Principles](../../skills/principle-redesign-from-first-principles/SKILL.md) integrates a new requirement as if it had been there from day one.\n- [Attack the Premise](../../skills/principle-attack-the-premise/SKILL.md) writes down the premise that two or more failed fixes shared and tests it directly before the next fix.\n- [Subtract Before You Add](../../skills/principle-subtract-before-you-add/SKILL.md) removes dead weight before building on top of it.\n- [Minimize Reader Load](../../skills/principle-minimize-reader-load/SKILL.md) collapses layers and hidden state a reader must hold in their head.\n- [Outcome-Oriented Execution](../../skills/principle-outcome-oriented-execution/SKILL.md) converges rewrites on the target design instead of preserving throwaway compatibility states.\n- [Experience First](../../skills/principle-experience-first/SKILL.md) chooses the user's result over implementation convenience.\n- [Exhaust the Design Space](../../skills/principle-exhaust-the-design-space/SKILL.md) builds two or three competing prototypes when there's no precedent.\n- [Build the Lever](../../skills/principle-build-the-lever/SKILL.md) builds the script that does or proves the work, so a reviewer can rerun it. When an agent keeps doing the same thing by hand, have it write the tool or skill it wishes it had. If a script can do a step the same way every time, use the script, and save agents for the judgment calls.\n\nThe architecture principles decide where state, validation, and compatibility live:\n\n- [Model the Domain](../../skills/principle-model-the-domain/SKILL.md) encodes repeated rules in one structure, not scattered conditionals.\n- [Boundary Discipline](../../skills/principle-boundary-discipline/SKILL.md) validates at the boundary and trusts internal types.\n- [Type System Discipline](../../skills/principle-type-system-discipline/SKILL.md) makes illegal states unrepresentable.\n- [Make Operations Idempotent](../../skills/principle-make-operations-idempotent/SKILL.md) converges retries on the same end state.\n- [Migrate Callers Then Delete Legacy APIs](../../skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md) migrates and deletes in one wave.\n- [Separate Before Serializing Shared State](../../skills/principle-separate-before-serializing-shared-state/SKILL.md) removes the sharing before adding coordination.\n\nThe verification principles define what counts as proof:\n\n- [Prove It Works](../../skills/principle-prove-it-works/SKILL.md) verifies the real artifact, not a proxy.\n- [Fix Root Causes](../../skills/principle-fix-root-causes/SKILL.md) reproduces and traces to the cause before changing code.\n- [Sequence Work into Verifiable Units](../../skills/principle-sequence-verifiable-units/SKILL.md) ends each small unit in a check before starting the next.\n- [Test Behavior, Not Implementation](../../skills/principle-test-behavior-not-implementation/SKILL.md) asserts what the code's users can observe, so a test fails when that behavior breaks and survives a change to the internals.\n- [Explain the Number](../../skills/principle-explain-the-number/SKILL.md) names what limits a measured number and rules out that it measured something else, before anyone trusts or reports it. [`/benchmark-checklist`](../../skills/benchmark-checklist/SKILL.md) turns it into seven questions you answer from real runs.\n\nThe delegation principles keep parallel work sane:\n\n- [Guard the Context Window](../../skills/principle-guard-the-context-window/SKILL.md) routes bulk reading to subagents and keeps findings in the main chat.\n- [Never Block on the Human](../../skills/principle-never-block-on-the-human/SKILL.md) proceeds on reversible work and presents the result.\n\nAnd one meta principle:\n\n- [Encode Lessons in Structure](../../skills/principle-encode-lessons-in-structure/SKILL.md) turns advice you've repeated twice into a lint, check, or script. [`/correct`](../../skills/correct/SKILL.md) applies it to a whole repo, as shown in [Make it yours](./09-make-it-yours.md#fix-the-environment-with-correct).\n\nDon't memorize the list. Skim it now, then come back when you catch the agent doing something a name here would have prevented. That's how the vocabulary sticks.\n\nNext: [Make it yours](./09-make-it-yours.md).\n"
    },
    {
      "id": "09-make-it-yours",
      "file": "09-make-it-yours.md",
      "number": "09",
      "title": "Make it yours",
      "markdown": "# Make it yours\n\npoteto-mode is one person's style. The playbooks, routing, and model roles underneath it work just as well with yours. This page covers generating a personal mode, capturing lessons from a session, fixing the repo so agents stop repeating mistakes, pruning agent-facing prose, authoring a focused skill, and testing a skill change before you trust it.\n\nStart smaller than you think. You don't need many skills on day one, or even this whole plugin. Prompt plainly, watch where agents fail, and add a skill or a check when the same failure shows up twice.\n\n## Generate your own mode with `/automate-me`\n\n```text\n/automate-me\n```\n\nYou don't describe your style, because [`/automate-me`](../../skills/automate-me/SKILL.md) reads it out of your history. It mines your recent transcripts in the active workspace for repeated preferences, in how you like replies, delegation, verification, code, prose, and process, then asks you which patterns are really you. It drafts `.cursor/skills/<your-name>-mode/SKILL.md` through Cursor's built-in `create-skill` flow, runs the draft through [`/unslop`](../../skills/unslop/SKILL.md), and opens a PR from a worktree so you review it like any other change.\n\nRun it again whenever your habits drift:\n\n```text\n/automate-me update my mode skill with everything since its last edit\n```\n\nUpdate mode mines only the history since the skill last changed. It keeps rules you haven't contradicted, revises the ones with new evidence, and adds sections only for new patterns.\n\n## Capture a session's lessons with `/reflect`\n\nRight after a task that taught you something, run:\n\n```text\n/reflect that took way too long. capture what we learned so the next run doesn't repeat it.\n```\n\n[`/reflect`](../../skills/reflect/SKILL.md) reads the transcript, keeps only lessons that would change a future agent's work, and sorts the proposals into `Accepted`, `Rejected`, and `Backlog`. It waits for your approval before any skill changes. Approve a proposal only if it would change a future decision. One weird session is an anecdote, not a rule.\n\n## Fix the environment with `/correct`\n\nWhen you correct agents for the same mistake again and again, the fix belongs in the repo, not in your next prompt. Rank the options by how well they hold:\n\n1. Make the mistake impossible with architecture or a better data structure.\n2. Block it with types, or with a lint or CI check whose error names the fix.\n3. Catch it with a test.\n4. Write it down as a doc or agent rule. Nothing fails when an agent skips a rule, so this comes last.\n\nHuman review isn't on the list. A reviewer who must catch the same mistake on every PR is the problem this fixes. [`/correct`](../../skills/correct/SKILL.md) does the work:\n\n```text\n/correct agents keep calling the database client directly instead of going through the repository layer\n```\n\nIt reads recent commits, reverts, review comments, and comments that explain workarounds, then groups the mistakes into classes. A class counts once it has happened twice. It fixes the most frequent classes one commit each, at the highest level that works, and proves each new check fails on a real past mistake. It also keeps a table in the agent instruction file that pairs each rule with what enforces it, so a rule that nothing enforces shows up as a repeat. The reply lists each class with its evidence, the level chosen, and why a higher level didn't work.\n\nRun it with no argument and it finds the classes from history on its own. `/reflect` and `/correct` split the work. `/reflect` improves skills from one session. `/correct` changes the repo so a mistake class can't come back. Pair it with `/architect` when the fix is a new boundary. [Run many projects in parallel](./07-overnight.md#run-many-projects-in-parallel) has a prompt that does both across a whole repo.\n\n## Prune agent-facing prose with `/no-prose`\n\n```text\n/no-prose\n```\n\n[`/no-prose`](../../skills/no-prose/SKILL.md) audits unstructured agent-facing markdown in scope (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/**`, `.cursor/skills/**`, and architecture docs), encodes mechanically enforceable claims as code, types, lints, or tests, and deletes claims that code or existing checks already enforce. If prose survives, it runs a 3-arm blinded ablation following the [Eval playbook](../../skills/poteto-mode/playbooks/eval.md) and deletes any text that misses the pre-registered prune bar.\n\n`/correct` and `/no-prose` split the work. `/correct` starts from recurring agent mistakes and encodes fixes. `/no-prose` audits existing docs, rules, and skills top-down and deletes prose that fails blinded ablation.\n\n## Author a focused skill\n\nWhen you already know the workflow you want to capture:\n\n```text\n/poteto-mode write a skill for verifying database migrations in this repo\n```\n\nWriting a skill matches the [Authoring or modifying a skill playbook](../../skills/poteto-mode/playbooks/authoring-a-skill.md), which routes through Cursor's built-in `create-skill`, validates the frontmatter and links, and ships the result through the Opening a PR playbook. Agent-facing prose has a higher bar than human prose, because an unhelpful sentence becomes an instruction some future agent follows. Let the playbook hold that bar rather than writing a `SKILL.md` freehand.\n\nTwo special cases have their own generators. A skill that must drive your app and prove behavior is a verification skill, so use [`/create-verification-skill`](../../skills/create-verification-skill/SKILL.md) and [`/maintain-verification-skill`](../../skills/maintain-verification-skill/SKILL.md) instead. A skill that checks a property of your code with a model checker, a proof, or another verifier is a formal verification skill, so use [`/create-formal-verification-skill`](../../skills/create-formal-verification-skill/SKILL.md) and [`/maintain-formal-verification-skill`](../../skills/maintain-formal-verification-skill/SKILL.md). [Verify and ship](./06-verify-and-ship.md#prove-a-property-with-a-formal-verification-skill) covers both kinds.\n\n## Write docs to a standard with `/technical-writing`\n\nSkills aren't the only prose you ship. For docs, RFCs, readmes, PR descriptions, and commit messages:\n\n```text\n/technical-writing review the readme changes\n```\n\n[`/technical-writing`](../../skills/technical-writing/SKILL.md) applies a layered standard. Its goal is prose that a tired engineer understands on the first read. It picks the document's mode first (tutorial, how-to, reference, or explanation), then works sentence by sentence: who does what, one thought per sentence, nothing readable two ways. Use it to review what you or an agent just wrote, or name it up front when you ask for a doc.\n\n## Test a skill change blind\n\nA skill edit affects every future session, so test it like the experiment it is. The same goes for adopting someone else's skill. Check that it makes the agent better on your work before you keep it.\n\n```text\n/poteto-mode run the eval playbook on this skill change. same task for both variants, candidates stay blind.\n```\n\nWhen a skill keeps missing and you know what it should do, change and test it in one task:\n\n```text\n/poteto-mode update the review skill so it flags missing migrations, and eval the change.\n```\n\nAsking for the eval up front keeps the edit honest. A fix written from one bad session tends to overfit that session, and over many edits the skill drifts. The eval catches the drift before it ships.\n\nThe [Eval playbook](../../skills/poteto-mode/playbooks/eval.md) is built around one failure mode, the observer effect. An agent that knows it's being evaluated behaves differently. So candidate agents get an organic-looking task in sanitized directories, never the words \"eval\" or \"candidate\", and never each other's existence. One judge scores all outputs under neutral labels, and chain-following gets graded from which files each candidate actually read, not from what it claims.\n\nRead every output yourself before accepting the verdict. If you disagree with the judge, suspect the rubric before you suspect your judgment.\n\n## Build a bot UI with `/make-bot-ui`\n\nOne situational skill is for Grok Bot users. [`/make-bot-ui`](../../skills/make-bot-ui/SKILL.md) builds a small page whose buttons wake a bot over a webhook routine. For example, you could swipe through a review queue and have each swipe ask the bot to act on that item. A server on your machine holds the webhook's sender key, so the key never reaches the browser or the chat. The skill also covers exposing the page on Tailscale.\n\n**Pitfall:** don't edit a skill mid-task because it's misbehaving. Fix it in its own PR and keep the task moving. A skill edit that ships tangled into feature work is invisible to review and impossible to evaluate.\n\nNext: [Recipes and pitfalls](./10-recipes-and-pitfalls.md).\n"
    },
    {
      "id": "10-recipes-and-pitfalls",
      "file": "10-recipes-and-pitfalls.md",
      "number": "10",
      "title": "Recipes and pitfalls",
      "markdown": "# Recipes and pitfalls\n\nPrompts worth copying, then the mistakes everyone makes once. Swap in your own paths and finish conditions. The recipes are deliberately informal. That's how they get typed in practice, and the skills read intent fine.\n\n![She tastes a finished dish while robots cook from a recipe box, with pinned cards reading /how, /tdd, and /loop above the counter.](./images/recipes.jpg)\n\n## Understand an unfamiliar subsystem\n\n```text\nuse /how first to understand how this initialization works. then use /why to figure out why it broke recently.\n```\n\nMechanics first, history second. Each skill's report tells you which sources it searched, so you know what the answer is grounded in.\n\n## Restate a noisy report before touching code\n\n```text\n/poteto-mode read this thread. restate the underlying issue in your own words, in plain english. don't change any code yet.\n```\n\nA misreading shows up in the restatement, where it costs one message to correct. Keep your own theory to yourself until the agent has stated its own. `/in-your-own-words` asks for the restatement alone, with no playbook.\n\n## Sharpen a prompt before you send it\n\n```text\n/sharpen write the onboarding doc for the new billing service.\n```\n\nThe agent names what an expert would do that you didn't ask for, the raw material they'd start from, their methods and tools, and an outside check that the result is right. It hands back your prompt rewritten to ask for that and doesn't do the task. Send the rewrite when it reads right.\n\n## Prototype before you pick\n\n```text\n/poteto-mode prototype a few options for the settings layout. put them behind a switcher and send me screenshots of each.\n```\n\nYou pick from things that run, not from descriptions. The agent answers its own layout and timing questions along the way.\n\n## Turn a settled design into a plan\n\n```text\n/poteto-mode turn this design into a plan. small verifiable PRs, each with its own proof.\n```\n\nAsk only after the design settles. The plan is the deliverable, and it names the playbook that will execute it.\n\n## Get a second opinion on a design\n\n```text\nask /arena for a second opinion on this thread and our approach\n```\n\nYour current design becomes one candidate among several, and the synthesis tells you whether the panel found something better or confirmed what you had. It costs little next to a design that is expensive to reverse.\n\n## Check independent slices in parallel\n\n```text\n/swarm check every package under packages/ against its check.sh. one worker per package. one report.\n```\n\nEach worker owns one package. The parent waits for every slice and returns one `PASS`, `ISSUES`, or `BLOCKED` report instead of raw worker dumps.\n\n## Review a branch skeptically\n\n```text\n/interrogate the whole branch, but skeptically. don't change anything yet. no nitpicks unless it's an actual bug or regression in behavior.\n```\n\nThe qualifiers do real work. \"don't change anything yet\" keeps it read-only, and the nitpick rule pre-filters the noise so the verified findings are worth your time.\n\n## Fix a bug through a failing test\n\n```text\n/poteto-mode repro the duplicate write first. if there's a cheap test path, /tdd it. then fix and rerun.\n```\n\n\"if there's a cheap test path\" matters. Forcing a test through brittle mocks proves less than running the real command, and the playbook is allowed to say so.\n\n## Repro and fix a report with proof\n\n```text\n/poteto-mode repro this with /verify-<app>. if it repros on main, fix it and show me a video as proof.\n```\n\n\"if it repros on main\" lets the run stop early when the bug is already gone. The video lets you check the fix before you read the diff.\n\n## Prove a property tests rarely reach\n\n```text\n/create-formal-verification-skill the retry queue. a message must never be delivered twice.\n```\n\nYou get one property checked in every case within a stated scope, a counterexample in your code's terms if the code already breaks it, and a project skill the next agent runs on any change to that code.\n\n## Vet a number before you post it\n\n```text\n/benchmark-checklist vet this 40% speedup before it goes in the pr description\n```\n\nYou get faster, slower, no measurable difference, or inconclusive, with the run count, the range, and what limits the number.\n\n## Stop correcting the same mistake\n\n```text\n/correct agents keep adding new config flags without registering them in the schema\n```\n\nThe fix lands in the repo as architecture, a type, a lint, or a test, so the next agent can't make the mistake.\n\n## Ask how without starting the work\n\n```text\n/poteto-help how do i get poteto-mode to stay on every turn?\n```\n\nYou get an answer, a prompt to send, and a link to the source. Nothing runs until you send that prompt.\n\n## Keep a run honest while you're away\n\n```text\nim going to bed, keep going autonomously until every fixture passes. do not stop. keep a decision log i can audit in the morning.\n```\n\nThe full contract is on the [overnight page](./07-overnight.md). The short form works once the task and finish condition are already in the conversation.\n\n## Redirect a drifting run\n\nSteering prompts are one line:\n\n```text\ni said the goal is to repro. i did not ask for a fix yet.\n```\n\n```text\napply prove it works. show me the real output, not the build log.\n```\n\n```text\n/unslop that, no emdashes\n```\n\nYou rarely need more words. You need the right name, and [the principles page](./08-principles.md) is the vocabulary.\n\n## Get the reply in plain words\n\n```text\n/bro\n```\n\nThat's the whole prompt. [`/bro`](../../skills/bro/SKILL.md) restates the last message like one human talking to another, no jargon, shorter. Use it when a reply is technically thorough and you still don't know what it said.\n\n## Catch up on a chat you left running\n\n```text\n/ketchup\n```\n\n[`/ketchup`](../../skills/ketchup/SKILL.md) tells you in plain words what changed since your last message, then lists each call waiting on you with its pick, evidence, and risk. It changes nothing while it reports.\n\nTo watch the catch-up instead, run [`/ketchup-video`](../../skills/ketchup-video/SKILL.md). It shows what happened in a short subtitled video of slides, and lists the calls waiting on you as text under it.\n\n## The pitfalls\n\n- **Enumerating skills in the prompt.** \"use /architect then /arena then /interrogate\" reorders steps the playbook already sequences. State the goal and constraints. Name a skill only to override a default.\n- **A vague finish condition.** \"make it better\" gives `/loop` nothing to check. Give a command or artifact that can pass or fail.\n- **Leading with your theory of the cause.** The agent searches wherever you pointed. Ask it to restate the problem first, then share your hunch.\n- **Taking the first design.** One attempt locks in the first shape the model thought of. Ask for prototypes or `/architect` and pick from evidence.\n- **Polishing an abstract plan.** Adversarial review of a plan with no code behind it invents risks that will never happen. Settle the open questions with prototypes, then review what got built.\n- **Parallel agents in one worktree.** They overwrite each other, and nobody can tell which agent changed what. Run them as cloud agents, or say \"own worktree per attempt\".\n- **Looping before you trust the loop.** A loop that can't verify its own work only makes unchecked work faster. Get the verification skill working first.\n- **Trusting an unvetted number.** A warm cache or a skipped code path can fake a speedup. Run `/benchmark-checklist` before the number goes anywhere.\n- **Correcting the same mistake by hand.** A correction in chat helps one run. `/correct` fixes the repo so no later run repeats it.\n- **Using `/arena` for coverage.** `/arena` repeats one design or code brief, then picks a base and grafts the best parts. `/swarm` partitions slices or declared race arms and aggregates one report.\n- **Accepting every review comment.** Bots and humans both file real catches and noise in one list. `/interrogate` keeps only the findings a rerun proves and lists what it dropped and why, and you can override either way.\n- **Treating `auto` as a model slug.** `auto` and `inherit-parent` mean \"omit the model field so the subagent inherits the parent chat model.\" [Setup](./01-setup.md) covers the roles.\n- **Reporting success off a green build.** A build proves it compiles. Ask for the real command, flow, stored value, or profile, and expect the evidence in the reply.\n- **Writing a `SKILL.md` freehand.** Route it through the [Authoring or modifying a skill playbook](../../skills/poteto-mode/playbooks/authoring-a-skill.md) so validation and review happen.\n\nThat's the guide. If you skipped ahead, go back to [setup](./01-setup.md) and run one real task. The habits stick from use, not from reading.\n\nBack to the [guide index](./README.md).\n"
    }
  ],
  "builtinPrompts": [
    {
      "id": "verify-skill",
      "category": "hands-off",
      "stage": "L0",
      "skill": "/create-verification-skill",
      "zh": {
        "title": "L0 前置：为项目建真实验证技能",
        "when": "首次在新仓库启用 pstack，或想升级到放心挂机前，先让 Agent 拥有你自己用的启动与验真脚本。",
        "example": "/create-verification-skill",
        "template": "/create-verification-skill <可选：重点覆盖的核心功能或启动入口>"
      },
      "en": {
        "title": "L0 Prereq: Create project verify skill",
        "when": "Run once per repo before trusting autonomous loops so agents prove behavior against the real app.",
        "example": "/create-verification-skill",
        "template": "/create-verification-skill <optional: core feature or entry point>"
      }
    },
    {
      "id": "formal-verify",
      "category": "hands-off",
      "stage": "L0",
      "skill": "/create-formal-verification-skill",
      "zh": {
        "title": "L0 进阶：并发/状态机形式化验真",
        "when": "重试、并发锁、状态机或解析器存在单测覆盖不到的边界，用 TLA+/形式化模型兜底。",
        "example": "/create-formal-verification-skill 作业租约与重试逻辑：同一任务绝不能并发跑两次。",
        "template": "/create-formal-verification-skill <关键模块>：<绝不能被破坏的不变量>"
      },
      "en": {
        "title": "L0 Advanced: Formal verification skill",
        "when": "Lock down races, retries, state machines, or parsers that ordinary unit tests miss.",
        "example": "/create-formal-verification-skill job lease and retry logic. a job must never run twice at once.",
        "template": "/create-formal-verification-skill <module>. <invariant that must never break>."
      }
    },
    {
      "id": "overnight-task",
      "category": "hands-off",
      "stage": "L3",
      "skill": "/poteto-mode · Autonomous run",
      "zh": {
        "title": "L3 单任务过夜契约（4 要素齐全）",
        "when": "满足 4 条信任条件后离开电脑：独立 worktree + 可判红绿检查 + 预授提交权限 + 决策日志 + 死胡同逃生阀。",
        "example": "/poteto-mode im going to bed. 在基于 main 的新 worktree 把所有调用方迁到新 parser。done means 零旧调用方、parser 全部 fixture 通过、旧 API 已删。keep a decision log. don't ask before committing. if stuck after 3 tries, stop and write up why.",
        "template": "/poteto-mode im going to bed. 在基于 <base> 的新 worktree 完成 <目标>。done means <可判红绿的检查命令与验收条件>。keep a decision log. don't ask before committing. if stuck after <N> failed attempts, stop and write up why."
      },
      "en": {
        "title": "L3 Overnight contract (all 4 guardrails)",
        "when": "Step away safely after verify skills exist: isolated worktree, pass/fail checks, commit permission, decision log, escape hatch.",
        "example": "/poteto-mode im going to bed. migrate every caller to the new parser in a fresh worktree off main. done means zero old callers, all parser fixtures pass, old api deleted. keep a decision log. don't ask before committing. if truly stuck, stop and write up why.",
        "template": "/poteto-mode im going to bed. <goal> in a fresh worktree off <base>. done means <pass/fail checks>. keep a decision log. don't ask before committing. if truly stuck, stop and write up why."
      }
    },
    {
      "id": "autopilot-stack",
      "category": "hands-off",
      "stage": "L3",
      "skill": "/poteto-mode · Autopilot-stack",
      "zh": {
        "title": "L3 多 PR 队列挂机（醒来自己审合并）",
        "when": "有一批独立需求/修复想一夜做成多个已验真 PR，保留最终合并决定权给自己。",
        "example": "/poteto-mode autopilot these changes, but don't merge. 每个 PR 独立验真，明早我来审并合并：<清单>",
        "template": "/poteto-mode autopilot these changes, but don't merge. 每个 PR 独立建并验真，明早我审核合并：<变更清单>"
      },
      "en": {
        "title": "L3 Multi-PR queue (verify only, no merge)",
        "when": "Build and independently verify a queue of PRs overnight while keeping merge approval in your hands.",
        "example": "/poteto-mode autopilot these five changes, but don't merge. i'll land them in the morning.",
        "template": "/poteto-mode autopilot these changes, but don't merge. i'll land them in the morning: <list of changes>"
      }
    },
    {
      "id": "autopilot-full",
      "category": "hands-off",
      "stage": "L3",
      "skill": "/poteto-mode · Autopilot-full",
      "zh": {
        "title": "L3 多 PR 全自动队列（含独立验真合并）",
        "when": "每个 PR 互不依赖且仓库有完整验证技能与 CI 门禁，由独立 verifier swarm 验真通过后自动合并。",
        "example": "/poteto-mode full autopilot on this queue. each item is independent. i want them merged by morning: <清单>",
        "template": "/poteto-mode full autopilot on this queue. each item is independent. i want them merged by morning: <独立任务清单>"
      },
      "en": {
        "title": "L3 Multi-PR full autopilot (verify + merge)",
        "when": "Run independent PRs end to end with a fresh verifier swarm gating each merge.",
        "example": "/poteto-mode full autopilot on this queue. each item is independent. i want them merged by morning.",
        "template": "/poteto-mode full autopilot on this queue. each item is independent. i want them merged by morning: <list of tasks>"
      }
    },
    {
      "id": "morning-audit",
      "category": "hands-off",
      "stage": "L3",
      "skill": "/show-me-your-work",
      "zh": {
        "title": "醒来审计决策日志（只看高风险项）",
        "when": "过夜跑完后不想翻几百行对话，让异构模型先审 decisions.tsv 并列出 Attention 清单。",
        "example": "/show-me-your-work catch me up on what you did last night",
        "template": "/show-me-your-work catch me up on <任务或昨夜运行>"
      },
      "en": {
        "title": "Morning audit of decision log",
        "when": "Review overnight runs via a cross-model audit of decisions.tsv starting from the Attention section.",
        "example": "/show-me-your-work catch me up on what you did last night",
        "template": "/show-me-your-work catch me up on <what ran while away>"
      }
    },
    {
      "id": "ketchup",
      "category": "hands-off",
      "stage": "L3",
      "skill": "/ketchup",
      "zh": {
        "title": "快速同步进展与待拍板项",
        "when": "离开一段时间回来，只读总结自上次消息以来的变更与所有等你决定的卡点。",
        "example": "/ketchup",
        "template": "/ketchup"
      },
      "en": {
        "title": "Catch up + pending decisions",
        "when": "Read-only plain-language summary of changes since your last message and every call waiting on you.",
        "example": "/ketchup",
        "template": "/ketchup"
      }
    },
    {
      "id": "pause-pickup",
      "category": "hands-off",
      "stage": "L3",
      "skill": "/poteto-mode · Pause / Pickup",
      "zh": {
        "title": "安全暂停 / 新会话续接分支",
        "when": "中途要合盖、重启或换会话接手未完成工作，写干净断点提交与交接笔记。",
        "example": "/poteto-mode pause safely",
        "template": "/poteto-mode <pause safely 或 take over this branch>"
      },
      "en": {
        "title": "Pause safely / pick up branch",
        "when": "Write a clean checkpoint commit and handoff note, or resume an in-flight branch in a fresh chat.",
        "example": "/poteto-mode pause safely",
        "template": "/poteto-mode <pause safely | take over this branch>"
      }
    },
    {
      "id": "bug-fix",
      "category": "daily",
      "stage": "L1",
      "skill": "/poteto-mode · Bug fix",
      "zh": {
        "title": "修 Bug（先复现再修 + 真实输出）",
        "when": "定位并修复缺陷；加 \"repro first\" 强制先拿到失败复现再动手，拒绝猜修。",
        "example": "/poteto-mode 重试中途落盘时会写出重复行。repro first, then fix and verify.",
        "template": "/poteto-mode <Bug 现象与触发条件>。repro first, then fix and verify, 附上修复前后真实输出。"
      },
      "en": {
        "title": "Bug fix (repro first + real proof)",
        "when": "Force a failing reproduction before editing, then prove the root-cause fix against the real output.",
        "example": "/poteto-mode export writes duplicate rows on mid-run retry. repro first, then fix and verify.",
        "template": "/poteto-mode <symptom and trigger>. repro first, then fix and verify with real before/after output."
      }
    },
    {
      "id": "feature",
      "category": "daily",
      "stage": "L1",
      "skill": "/poteto-mode · Feature",
      "zh": {
        "title": "加新功能（带不变量与双端验真）",
        "when": "新增或修改行为；提前写明什么不能变以及怎么验真，让 playbook 自动规划数据结构与验证。",
        "example": "/poteto-mode 给这个命令增加 --json 参数。原有文本输出保持字节一致，两端都跑真实命令验证。",
        "template": "/poteto-mode 新增 <功能目标>。<不能破坏的不变量> 保持不变。用 <验收命令> 验证全部路径。"
      },
      "en": {
        "title": "Build feature with invariants",
        "when": "State desired behavior, what must stay unchanged, and the exact verification check.",
        "example": "/poteto-mode add a --json flag to this command. text output stays byte-identical. verify both.",
        "template": "/poteto-mode build <feature>. <invariant> stays unchanged. verify with <check command>."
      }
    },
    {
      "id": "refactor",
      "category": "daily",
      "stage": "L1",
      "skill": "/poteto-mode · Refactoring",
      "zh": {
        "title": "零回归重构（先锁基线再删改）",
        "when": "只调代码结构不改外部行为；强制先录基线输出，改完对比证明零回归。",
        "example": "/poteto-mode 把解析逻辑收拢到一个模块，行为零变化。先录基线输出，改完对比证明一致。",
        "template": "/poteto-mode 重构 <模块或文件>，行为零变化。先记录当前基线输出，改完对比证明一致。"
      },
      "en": {
        "title": "Behavior-preserving refactor",
        "when": "Pin baseline behavior before moving structure and prove zero drift after.",
        "example": "/poteto-mode move parsing into one module, zero behavior change. record output first and prove identical after.",
        "template": "/poteto-mode refactor <module>, zero behavior change. record baseline output first and prove it matches after."
      }
    },
    {
      "id": "perf",
      "category": "daily",
      "stage": "L1",
      "skill": "/poteto-mode · Perf issue",
      "zh": {
        "title": "性能优化（先采样实测再动手）",
        "when": "排查慢操作或回归；给出具体数字，要求先 trace 找瓶颈，改完用 benchmark-checklist 核验。",
        "example": "/poteto-mode 启动在这个样例上耗时 1.8s。先 trace 找到实测瓶颈，修复并给优化前后数据。",
        "template": "/poteto-mode <操作> 在 <样例> 耗时 <当前耗时>。先 trace 定位实测瓶颈，再改并给前后对比数据。"
      },
      "en": {
        "title": "Perf fix (trace first, measure after)",
        "when": "Fix a measured slowness with profiling evidence and vetted before/after numbers.",
        "example": "/poteto-mode startup takes 1.8s on this fixture. trace it, fix the measured cause, show before and after.",
        "template": "/poteto-mode <operation> takes <time> on <fixture>. trace the real bottleneck, fix it, and show before/after."
      }
    },
    {
      "id": "tdd",
      "category": "daily",
      "stage": "L1",
      "skill": "/tdd",
      "zh": {
        "title": "廉价单测路径直接走 TDD",
        "when": "已在上下文中聊清缺陷且本地测试跑得快，先写红测再写最小修复。",
        "example": "/tdd implement",
        "template": "/tdd <implement 或 具体待测行为>"
      },
      "en": {
        "title": "Red-green TDD fix",
        "when": "Write the smallest failing test first when a fast local test path exists.",
        "example": "/tdd implement",
        "template": "/tdd <implement or behavior to test first>"
      }
    },
    {
      "id": "how-why",
      "category": "understand",
      "stage": "L1",
      "skill": "/how · /why · /teach",
      "zh": {
        "title": "改前摸清机制与历史决策",
        "when": "接手陌生模块或怀疑某段奇怪代码存在历史约束，先只读查实代码与提交记录。",
        "example": "/how 任务取消链路怎么走？查一下有没有 N+1 查询？",
        "template": "/<how 或 why 或 teach> <模块或问题>？只读调查，先不改代码。"
      },
      "en": {
        "title": "Trace mechanics and commit history first",
        "when": "Investigate how a subsystem works or why a quirk exists from code and git history before editing.",
        "example": "/how do we cancel runs? do we have an n+1 when looking up runs?",
        "template": "/<how | why | teach> <subsystem or question>? read-only, do not edit yet."
      }
    },
    {
      "id": "reframe-sharpen",
      "category": "understand",
      "stage": "L1",
      "skill": "/in-your-own-words · /sharpen · /reframe",
      "zh": {
        "title": "需求模糊先复述 / 磨深提示词",
        "when": "贴了复杂报错怕 Agent 误解，或任务很大想在开跑前把 Prompt 磨深并先做小实验。",
        "example": "/sharpen 帮我给这个同步引擎做断点续传和冲突恢复",
        "template": "/<in-your-own-words 或 sharpen 或 reframe> <原始需求或背景>"
      },
      "en": {
        "title": "Playback, sharpen, or reframe prompt",
        "when": "Catch misunderstandings before code changes, or deepen an ambiguous brief before running.",
        "example": "/sharpen add resumable sync and conflict recovery to this engine",
        "template": "/<in-your-own-words | sharpen | reframe> <raw goal or context>"
      }
    },
    {
      "id": "blast-radius",
      "category": "understand",
      "stage": "L1",
      "skill": "/blast-radius",
      "zh": {
        "title": "动刀前实测爆炸半径",
        "when": "看似只改一小处，但担心牵连隐蔽调用方或共享状态，要求跑代码证明安全前提。",
        "example": "/blast-radius 修改 config.json 中 routing 字段的空对象语义会影响哪些路径？",
        "template": "/blast-radius <准备修改的符号、字段或行为>"
      },
      "en": {
        "title": "Prove blast radius before changing",
        "when": "Find everything a small-looking edit could break and prove the safety invariant by running code.",
        "example": "/blast-radius changing how empty routing objects are normalized in config.json",
        "template": "/blast-radius <symbol, schema, or behavior you plan to change>"
      }
    },
    {
      "id": "architect",
      "category": "design",
      "stage": "L2",
      "skill": "/architect",
      "zh": {
        "title": "跨模块先定类型与边界",
        "when": "改动跨越函数或模块边界，先对比两套结构并锁死调用方接口再写实现。",
        "example": "/architect 写代码前先设计导入流水线的类型和模块边界，重点保证调用方极简。",
        "template": "/architect 写代码前先设计 <模块或接口>，重点约束：<核心目标或调用方式>。"
      },
      "en": {
        "title": "Settle types and module shape first",
        "when": "Compare two concrete shapes with types and ownership before locking in cross-boundary code.",
        "example": "/architect design the import pipeline before writing code. i care most about caller ergonomics.",
        "template": "/architect design <module or interface> before writing code. focus on <constraints>."
      }
    },
    {
      "id": "arena",
      "category": "design",
      "stage": "L2",
      "skill": "/arena",
      "zh": {
        "title": "多 CLI 方案擂台赛 + 跨厂商裁判",
        "when": "关键设计/实现有多种可行路径，并行跑多份候选，由不同厂商裁判打分并嫁接最佳部分。",
        "example": "/arena 按原话并发 3 路实现缓存键设计，跨厂商评审后嫁接最优解并验证。",
        "template": "/arena <任务描述>，并发 <3> 路候选，跨厂商评审后选基线嫁接最优方案并验证。"
      },
      "en": {
        "title": "Multi-CLI bakeoff with cross-vendor judge",
        "when": "Run N parallel attempts on a high-stakes design, score via cross-vendor judge, and graft the best parts.",
        "example": "/arena this, 3 candidates. the cache key format is expensive to change later.",
        "template": "/arena <task>, <3> candidates. compare proposals, graft the best parts, and verify."
      }
    },
    {
      "id": "swarm",
      "category": "design",
      "stage": "L2",
      "skill": "/swarm",
      "zh": {
        "title": "并行分片扫描 / 多路独立检查",
        "when": "需要对多个目录、包或回归切片并行跑相同检查，汇总成一份报告。",
        "example": "/swarm 对 packages/ 下每个包独立运行 check.sh，每包一个 worker，汇总成一份报告。",
        "template": "/swarm 并行检查 <目标列表或目录>，每片独立验证 <检查项>，最后汇总一份报告。"
      },
      "en": {
        "title": "Parallel slice sweep / coverage swarm",
        "when": "Fan out independent workers across packages, slices, or race checks and aggregate one report.",
        "example": "/swarm check every package under packages/ against its check.sh. one worker per package. one report.",
        "template": "/swarm check <targets> for <condition>. one worker per slice. one aggregated report."
      }
    },
    {
      "id": "interrogate",
      "category": "design",
      "stage": "L2",
      "skill": "/interrogate",
      "zh": {
        "title": "多模型对抗挑刺（只留实跑证明的问题）",
        "when": "提 PR 或合并前让不同模型尝试攻破当前改动，凡没实跑证明的臆想直接剔除。",
        "example": "/interrogate review this branch against main",
        "template": "/interrogate review <this pr / current diff / branch>"
      },
      "en": {
        "title": "Adversarial multi-model review",
        "when": "Have different models try to break your diff; keep only findings proven by an actual run.",
        "example": "/interrogate review this pr.",
        "template": "/interrogate review <this pr or diff>"
      }
    },
    {
      "id": "clean-pr",
      "category": "verify",
      "stage": "L2",
      "skill": "/no-comments · /unslop · Open PR",
      "zh": {
        "title": "提交前去废话注释并拆成干净 PR",
        "when": "功能做完准备送审：先用 Comment Sicko 剥离多余注释，去 AI 腔后整理小而有序的提交。",
        "example": "/no-comments the diff，再用 /poteto-mode open the pr，小步有序提交并附验证证据。",
        "template": "/no-comments <范围> 并清理多余实现，随后 /poteto-mode open the pr（小步提交 + 真实证据）。"
      },
      "en": {
        "title": "Strip comments and open clean PR",
        "when": "Run Comment Sicko on the diff, unslop prose, and open a PR with small ordered commits and proof.",
        "example": "/no-comments the diff, then /poteto-mode open the pr. small ordered commits, evidence in body.",
        "template": "/no-comments <scope>, then /poteto-mode open the pr. small ordered commits, evidence in description."
      }
    },
    {
      "id": "babysit-ship",
      "category": "verify",
      "stage": "L2",
      "skill": "/poteto-mode · Babysit / Shipping",
      "zh": {
        "title": "盯 PR 变绿 / 逐个独立验真合栈",
        "when": "PR 已开不想人工刷 CI 和机器人评论；或绿灯栈准备合入前让独立验证器逐个把关。",
        "example": "/poteto-mode babysit pr 123. get it green.",
        "template": "/poteto-mode <babysit this pr. get it green | land the stack>"
      },
      "en": {
        "title": "Babysit PR to green / land verified stack",
        "when": "Triage CI failures and review threads sceptically, or independently verify and merge a PR stack bottom-up.",
        "example": "/poteto-mode babysit this pr. get it green.",
        "template": "/poteto-mode <babysit this pr. get it green | land the stack>"
      }
    },
    {
      "id": "reflect-correct",
      "category": "verify",
      "stage": "L2",
      "skill": "/reflect · /correct · /automate-me",
      "zh": {
        "title": "把反复踩的坑固化成规则/门禁",
        "when": "发现自己在多次对话里重复纠正同一类错误，把教训固化进架构/类型/lint/测试/技能。",
        "example": "/correct 挖掘最近提交和评审中 Agent 反复犯的错，把能用类型/lint/测试锁死的都固化。",
        "template": "/<reflect 或 correct 或 automate-me> <补充范围或本次教训>"
      },
      "en": {
        "title": "Encode repeated mistakes into guardrails",
        "when": "Mine recurring agent mistakes and fix them in architecture, types, lint, CI, tests, or skills.",
        "example": "/correct",
        "template": "/<reflect | correct | automate-me> <optional scope or lesson>"
      }
    }
  ]
};
