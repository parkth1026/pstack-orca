import { sha256Normalized } from './upstream.mjs'
import { REPLACE, transforms } from './orca-transforms.mjs'
import { LOCAL_SKILLS, TEAM_KIT_SKILLS } from '../bundle-sources.mjs'

const compiledOnly = /cursor|\.mdc\b|inherit-parent|Fable|# defaults:|readonly strips MCP/i
const directives = [
  /`Task`|Task (?:tool|subagent|call)|Bug\s*bot|\bCanvas\b|update_state|AskQuestion|SendToUser|subagent_type|run_in_background|cloud_base_branch|environment:\s*["']?cloud|cloud agent|agent-transcripts|file_attachments|create-skill|Cursor Automations?|`\/loop`|~\/\.cursor|claude-(?:opus|sonnet|haiku|fable)-\d|gemini-\d/i,
  /git\s+worktree\s+remove\b[^\n]*--force|worktree-audit\.sh|when installed|Skipped in Orca|Custom Mode|Plan Mode|Option\+Enter|Alt\+Enter|cost paragraph/i,
]

const reviewedBindings = {
  'agents/poteto-agent.md': '4d1542bf8420752b02f3553749cef2ee86b5e0941fc470fc687295d13b626232',
  'skills/arena/SKILL.md': '53a06a41f9b3e8062e293f1326c8d0c5aec7c82b0f6e2111e545074a994282fd',
  'skills/automate-me/SKILL.md': 'f2eff5f82a9d23690f7a3c1db87f1efae9665057d28d5844b1f7dc17ab51d8c1',
  'skills/how/SKILL.md': 'a58adc5488ce299718d3d9e53e3033b0c1d8baa9fe37a35aefd335e2941c1efa',
  'skills/make-bot-ui/SKILL.md': '5c20442c071f843ec2c0627b0debc00e995a6e97361ff5a3c7e468b09ac8a9ac',
  'skills/no-comments/SKILL.md': 'cd2d40809a67f4f3064b192fdbdc5c13f667a6c74100a949e50618dcff857114',
  'skills/poteto-help/references/guide/01-setup.md': '9a821517e240d0f97b6ea085db1de68e693ed1586cd759f05d84c49971b7643c',
  'skills/poteto-help/references/guide/02-poteto-mode.md': 'e43026298cc75ca44b9628a1a66c630030e32b2ee5a95500afb0b69d96021674',
  'skills/poteto-help/references/guide/07-overnight.md': '7cbaa9d8621bb5a6ce6a4df15ccf4d64b2b9be7a2f838a020f899669bcd3813e',
  'skills/poteto-help/references/guide/09-make-it-yours.md': '5744d257fade7d180c588bc2ca47dbc4b73425ef2230726d8f5bb084341bc910',
  'skills/poteto-help/references/guide/10-recipes-and-pitfalls.md': '7ff7a8e6ab7a11dbd30790b5ea8d61e97ea146201be177301303d8464d89770c',
  'skills/poteto-help/references/prompting.md': 'a782ef91fd61f5637f8a92ab00c1d9af149833cac54dc51981475412e57ac162',
  'skills/poteto-mode/playbooks/autonomous-run.md': '50c86a46d548a0e3428a5d0303052a3d610ec8cbed0fa95a1df581b03461ccfe',
  'skills/poteto-mode/playbooks/autopilot-full.md': '820899ef2c715254823b1cf60859a4653b8ffb4981a5d1d6d54d14d1c1a45e8c',
  'skills/poteto-mode/playbooks/babysit.md': '9f86390ce5ff9c28abcad108be2ae3a3bdd0fc124461b9ec118d92b3d5db5402',
  'skills/poteto-mode/playbooks/eval.md': '4b3a91c19dd608c640da7bc52fe29eeda88e8e2c9d5c8ec5ae0035831306bdfb',
  'skills/poteto-mode/playbooks/hillclimb.md': '5f3c6010f16d3e2147789d2b8a789e087a910d74a37a4756f3d75f6f9dbf3842',
  'skills/poteto-mode/playbooks/perf-issue.md': '24dfd1c37044a36b25df40a649dda5f9b4f7abe9db01497f9eada527b3c7e362',
  'skills/poteto-mode/playbooks/refactoring.md': '55759f69fe201fa4550326762b531f71e2584debd0186cbf9dbbc39588e90115',
  'skills/poteto-mode/playbooks/session-pickup.md': 'e77d1c224f992a72e7b1a71fc8d1109c8db0481f37affcd74ec5040546b89ff4',
  'skills/poteto-mode/playbooks/visual-parity.md': '242a24b2d0e78ee68c6a924d8281eecaa5dec6034b2b0294ce7f1d1bb7a6405c',
  'skills/poteto-mode/playbooks/worktree-cleanup.md': 'c72b63d4bc70b7f4256a94e39023dc759a95a221df2eda067f346108cf94a40a',
  'skills/poteto-mode/poteto-agent.md': '4d1542bf8420752b02f3553749cef2ee86b5e0941fc470fc687295d13b626232',
  'skills/poteto-mode/references/bugbot-triage.md': 'adf62cfc38033292b92db03d634643fb6d03fb57e32e29f17109b436d6267980',
  'skills/recall/SKILL.md': 'b0b24cde22bed1d2de89c6d52f3236a1ec1b40014c953a2a1554e304ccfd7a12',
  'skills/reflect/SKILL.md': '08d70818a9ad1d65ba6d5a6b50316dd96c3c63ed1c54275f65d8a18586bac1cb',
  'skills/show-me-your-work/SKILL.md': '22d6f51492086b26e2bb848bb0c17ba1855ee05e073acf22828f90968d71f6c7',
  'skills/swarm/SKILL.md': '7e559451f761f1fd1640854f076a0759b164b4bdf239fe39d9fda33ea42287db'
}

function bindingText(text) {
  return text.replace(/\n+$/, '').split(/\n[ \t]*\n/).filter(block =>
    /\bTask\b/.test(block) || directives.some(pattern => pattern.test(block))
  ).join('\n\n')
}

export function checkPilot(files, markdown, adapter, problems) {
  for (const [path, text] of markdown) {
    const bindings = bindingText(text)
    if (bindings && reviewedBindings[path] !== sha256Normalized(bindings)) {
      problems.push(path + ': Unmapped upstream tool or unreviewed host instruction: ' + bindings)
    }
    for (const [name] of text.matchAll(/\bcontrol-[a-z-]+/g)) {
      if (name !== 'control-notes' && !files.has('skills/' + name + '/SKILL.md')) problems.push(path + ': Unmapped verification skill: ' + name)
    }
  }

  if (!/Mandatory verification, independent review and authorization.*BLOCKED/.test(adapter) || /Skipped in Orca/i.test(adapter)) problems.push('Mandatory Orca gates must stop with BLOCKED')
  if (adapter.split('\n').some(line => line.length > 500)) problems.push('Split long adapter instructions for readability')

  const targets = [...LOCAL_SKILLS, ...TEAM_KIT_SKILLS, 'no-comments', 'setup-pstack']
  for (const name of targets) {
    if (!files.has('skills/' + name + '/SKILL.md')) problems.push('Missing bundled target: ' + name)
  }
  for (const path of [...Object.keys(transforms), ...Object.keys(REPLACE), 'skills/setup-pstack/SKILL.md', 'skills/control-ui/SKILL.md', 'skills/control-cli/SKILL.md']) {
    const text = markdown.get(path)
    if (!text) {
      problems.push('Missing compiled output: ' + path)
      continue
    }
    for (const pattern of [compiledOnly, ...directives]) {
      const leak = text.match(pattern)
      if (leak) problems.push(path + ': banned host binding or behavior: ' + leak[0])
    }
    if (path.endsWith('/shipping.md') && (
      !text.includes('One independent Orca verifier per PR') ||
      !text.includes('Only a verdict from an agent that did not write the code counts') ||
      !text.includes('BLOCKED') || /self[- ](?:sign|approv)|authors? (?:can|may) (?:sign|approv|verify)/i.test(text)
    )) problems.push(path + ': require independent non-author verification')
  }
}
