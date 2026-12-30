import { readFileSync } from 'node:fs'

const books = 'skills/poteto-mode/playbooks/'

export const REPLACE = {
  'skills/deslop/SKILL.md': 'deslop.md',
  [books + 'authoring-a-skill.md']: 'authoring-a-skill.md',
}

export const transforms = {
  'skills/poteto-help/SKILL.md': {
    spans: [
      ['and mention once that a Custom Mode keeps it on.', 'and mention once how to invoke it per task.'],
      ['https://github.com/cursor/plugins/blob/main/pstack/', 'https://github.com/parkth1026/pstack-orca/blob/main/tree/'],
      ["No `~/.cursor/rules/pstack-models.mdc` means `/setup-pstack` hasn't run for this user, so every role uses its default model.",
        'Missing or empty routing overrides mean each CLI uses Orca **Settings > Agents** defaults.'],
      ['Run parallel checks over slices, or race workers, as cloud agents', 'Run parallel checks or race workers in isolated worktrees'],
      ['Pick a model for each role and a reasoning budget', 'Configure optional role overrides'],
      ["Without `/poteto-mode`, a phrase such as \"babysit this pr\" can start Cursor's own skill for the same job instead.",
        'Name `/poteto-mode` to select the bundled playbook.'],
      ["pstack has no planning skill. Cursor's Plan Mode works alongside it. ", ''],
      ['It was started with Enter. Start it as a Custom Mode, or start each task with `/poteto-mode`.', 'Start each task with `/poteto-mode` or `$poteto-mode` in Codex.'],
      ['The rule from `/setup-pstack` applies to new chats. Start one.', 'Check Role Overrides and the launch receipt of a new worker.'],
      ['See the cost paragraph under Get set up.', 'Review worker count, panel size and selected models before the next run.'],
      ["Only `/setup-pstack` loads from the user's words. The others load when the user types them or when `/poteto-mode` runs them, and it doesn't run every skill.",
        'Name the skill explicitly. For manual skills, read the installed SKILL.md directly.'],
      ['Give each agent its own worktree, or run them as cloud agents, which each get their own machine.', 'Give each parallel writer an isolated child worktree.'],
      ['`/loop` needs', 'A repeatable task needs'],
    ],
    dropBlocks: ['- `/loop` and `/create-skill` are Cursor built-ins.'],
    sections: [
      ['When the model rule is missing', '## Start a task with', [
        'If setup or cost matters, offer role configuration once per chat. Combine it with any question above. Users can keep the defaults and start immediately.',
        '',
        '## Get set up',
        '',
        '1. Open **pstack setup** in the Orca sidebar and sync the desired hosts in **1. Install**.',
        '2. Keep **Settings > Agents** defaults or configure `code`, `judgment`, `swarm`, `reviewers` and `judge` in **2. Role Overrides**.',
        '   Check `$XDG_CONFIG_HOME/pstack-orca/config.json` when set, otherwise `~/.config/pstack-orca/config.json`.',
        '3. Start each task with `$poteto-mode` in Codex or `/poteto-mode` in Claude Code and Antigravity CLI. Include the goal and a check. **3. Quick Start** offers examples.',
        '',
        'Use the [Orca adapter](../poteto-mode/orca.md) and [setup skill](../setup-pstack/SKILL.md) for current instructions. The bundled upstream guide gives workflow examples. Orca instructions take precedence for host behavior.',
      ]],
      ['Whether `/poteto-mode` stays on', '## Pick a skill', [
        'Invoke the skill per task. Say "new task" to pick a fresh playbook mid-chat.',
        'For a verified local branch use [`/pstack-autopilot`](../pstack-autopilot/SKILL.md) (`$pstack-autopilot` in Codex). The Visual Guide workbench provides a Project Bot prompt for recurring use.',
      ]],
      ['Not in pstack:', '- pstack has no', [
        'Bundled with pstack for Orca',
        '',
        '- [`/deslop`](../deslop/SKILL.md) cleans the task diff before commit.',
        '- [`control-ui`](../control-ui/SKILL.md) and [`control-cli`](../control-cli/SKILL.md) are bundled Orca-native verification skills.',
      ]],
    ],
  },
  'skills/poteto-mode/SKILL.md': {
    spans: [
      ["- Starting any agent, whether a Task subagent or a Project worker → the first line of its kickoff is `Read <path>/worker.md before anything else.`, with `<path>` the absolute path of this skill's folder. The operator's rules live in skills that only load from a slash command, so they reach another agent no other way. Keep the rest of the kickoff to the goal and the task, plus this file's absolute path for a `poteto-agent`.",
        '- Starting any agent, including native subagents and Orca workers → begin its kickoff with `Read <path>/worker.md before anything else.` Use the absolute path of this skill folder. Include the goal, assigned task and the absolute SKILL.md path for a `poteto-agent`.'],
      ['`/deslop` from the `cursor-team-kit` plugin', 'bundled [`/deslop`](../deslop/SKILL.md)'],
      ['`control-ui` or `control-cli` from `cursor-team-kit`', 'bundled [`control-ui`](../control-ui/SKILL.md) or [`control-cli`](../control-cli/SKILL.md) on the real surface'],
      [", not Cursor's built-in babysit skill", ''],
      ['Copy its steps into the todolist tool first.', 'Track its steps in host todos or a written checklist first.'],
    ],
    sections: [
      ['## Subagents', "You own every subagent's work.", [
        '## Subagents',
        '',
        'The receiving chat runs the playbook, owns the plan, reviews the diff and verifies the result. Use `poteto-agent` for direct playbook delegation. Routed skills keep their own role instructions.',
        '',
        'Follow [orca.md](./orca.md) for dispatch, receipts and fallback. Read sparse `routing` overrides. Use `code` for implementation, `judgment` for prose and analysis, `swarm` for verification and mechanical work, `reviewers` for panels and `judge` for independent cross-vendor decisions.',
        '',
        'Honor explicit task choices first. Otherwise use configured seats or Orca **Settings > Agents** defaults. Dispatch overrides through `orca orchestration worker-start`. Pass file paths, run workers asynchronously and keep parallel writers isolated.',
        'If required delegation, verification, independent review or authorization is unavailable, report `BLOCKED` and stop the dependent step.',
      ]],
    ],
  },
  [books + 'feature.md']: {
    spans: [
      ['a subagent using your configured feature model (default `claude-opus-5-5-xhigh-fast`)', 'a `poteto-agent` via the `code` role in [orca.md](../orca.md)'],
      ["Pick each subagent's reasoning level for the job, per the Subagents section. ", ''],
    ],
  },
  [books + 'bug-fix.md']: {
    spans: [
      ["Pick each subagent's reasoning level for the job, per the Subagents section.", 'Follow [orca.md](../orca.md) for routing.'],
      ["with Cursor's `/loop` command", 'with the host loop or a continuation prompt and a reproducible stop condition'],
      ['a subagent using your configured bug-fix model (default `claude-opus-5-5-xhigh-fast`)', 'a `poteto-agent` via the `code` role'],
    ],
  },
  [books + 'opening-a-pr.md']: {
    spans: [
      ['Run `/deslop` from `cursor-team-kit` over the diff before commit.', 'Run bundled [`/deslop`](../../deslop/SKILL.md) and dispatch `comment-sicko` per [orca.md](../orca.md) before commit. Stop before external writes unless authorized.'],
    ],
  },
  [books + 'shipping.md']: {
    spans: [
      ['One verifier per PR, each a Cursor cloud agent,', 'One independent Orca verifier per PR, dispatched via `swarm` in an isolated child worktree per [orca.md](../orca.md),'],
      ['from `cursor-team-kit`', 'bundled with pstack for Orca'],
      ['on that PR. Only a verdict from an agent that did not write the code counts', 'on that PR. If verification, independent review or authorization is unavailable, stop with `BLOCKED`. Only a verdict from an agent that did not write the code counts'],
      ['under `/loop`', 'using the host loop or explicit continuation prompts'],
    ],
  },
}

export function compile(files, problems, anchors) {
  for (const [path, replacement] of Object.entries(REPLACE)) {
    const source = path.startsWith('skills/deslop/') ? 'cursor-team-kit/' : 'pstack/'
    if (!files.has(path) || !anchors[source + path]) {
      problems.push('Missing REPLACE source or anchor: ' + path)
      continue
    }
    const text = readFileSync(new URL('../adapter/replacements/' + replacement, import.meta.url), 'utf8')
    files.set(path, Buffer.from(text.replace(/\r\n/g, '\n')))
  }
  for (const [path, rules] of Object.entries(transforms)) {
    if (!files.has(path) || !anchors['pstack/' + path]) {
      problems.push('Missing transform source or anchor: ' + path)
      continue
    }
    let text = files.get(path).toString()
    function unique(span) {
      const hits = text.split(span).length - 1
      if (hits !== 1) problems.push(path + ': expected exactly one hit for ' + span + ', found ' + hits)
      return hits === 1
    }
    for (const [from, to] of rules.spans ?? []) {
      if (unique(from)) text = text.replace(from, () => to)
    }
    for (const block of rules.dropBlocks ?? []) {
      const exact = '\n' + block + '\n'
      if (unique(exact)) text = text.replace(exact, '\n')
    }
    for (const [from, until, lines] of rules.sections ?? []) {
      if (!unique(from) || !unique(until)) continue
      const start = text.indexOf(from)
      const end = text.indexOf(until)
      if (start >= end) problems.push(path + ': reversed section ' + from)
      else text = text.slice(0, start) + lines.join('\n') + '\n\n' + text.slice(end)
    }
    files.set(path, Buffer.from(text))
  }
}
