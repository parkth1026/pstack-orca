# Set up pstack

In Orca, open the command palette. Start a new chat after installing.

## Install

Open **pstack setup**, select agents, preview the paths and confirm. For private Claude Code, launch with the CLAUDE_CONFIG_DIR shown in status. Open a new Orca chat. Codex uses `$poteto-mode`. Claude Code, Antigravity CLI, OMP and ZCode use `/poteto-mode`. For other agents, open the pstack status, copy the portable SKILL.md path and ask the agent to read it with its Orca ID and the skill name `poteto-mode`.

## Pick your models for catalog-based sessions

In Orca run `/setup-pstack` once (`$setup-pstack` in Codex, or `setup-pstack` through the portable entry). Review the recommended budget and grouped roles, or customize them. Repeat to check existing settings without rewriting them. Run setup before the first dispatch. If a shared role becomes unavailable, stop only that role.

Use `large` for xhigh, `medium` for high and `small` for medium reasoning. Verify aliases and each panel seat through the adapter before dispatch.

## Optional verification

You can add a project check later with `/create-verification-skill` or a formal check with `/create-formal-verification-skill`. See [Verify and ship](./06-verify-and-ship.md).

## Keep the cost in check for catalog-based sessions

pstack spends extra tokens on subagents and review panels. That's the price of the rigor. To spend fewer:

- Rerun `/setup-pstack` and pick a smaller reasoning budget or cheaper models. A strong model in the main chat with cheaper, faster models in the code roles is a good split.
- Set a role to `auto` or `inherit-parent` to use the verified host default, which may differ from this chat's model.
- Shorten a panel list. Each entry runs one subagent.
- Save `/poteto-mode` for work that needs rigor. A small, obvious edit doesn't.

## Run your first task

In Codex use `$poteto-mode` for the example below. Pick something real but small, and describe it the way you'd describe it to a colleague:

```text
/poteto-mode add a --json flag to this command. text output stays byte-identical. verify both.
```

Watch the todo list. Its first items are the matched playbook's steps copied in, the Feature playbook for this prompt.

Use the same command again in a new chat.

Next: [Route work through `/poteto-mode`](./02-poteto-mode.md).
