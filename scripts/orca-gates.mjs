import { sha256Normalized } from './build-guide.mjs'
import { REPLACE, transforms } from './orca-transforms.mjs'
import { LOCAL_SKILLS, TEAM_KIT_SKILLS } from '../bundle-sources.mjs'

const reviewedTaskLines = [
  '4d1542bf8420752b02f3553749cef2ee86b5e0941fc470fc687295d13b626232',
  'f8646ed85c8a159678221a48aa4ada79960c948d461fe74a49ab32c2f67d5a26',
  'e0065a2510cb09f33599ec73e68c9a8d797d5a1a6aa9f43ae93bfbff446256a0',
  'a58adc5488ce299718d3d9e53e3033b0c1d8baa9fe37a35aefd335e2941c1efa',
  '180c90dd526b2231c4570fae2697a46a00c138a31c11f4f91331231b1f773c54',
  '3f4f27741369f199a8a529502977e7527b92f1887f3fd5108cb59a42a86c835b',
  '88f38a30b2bb7db9eddb6966777937686eedd13b2598ac44f21589e467f8dab1',
  '0753d7b8daac79719059d85bb603f4678795794b24aa70a57f2dd7beb7d66fba',
  'd0aae5b2aecc516ef8bb0d6e2c1daf4bfd1b767566b53d764aaa11dab8309c2d',
  'e9989c27bd587f4cd02b3e7bcbb7745810325c3b8a046bc72d9077453f4a5923',
  '38caa6e05f80f50985f1372af2f415ac3d35b57b7eec73708df563056528cf65',
]

const banned = [
  /cursor|\.mdc\b|inherit-parent|Fable|claude-(?:opus|sonnet|haiku)-\d|gemini-\d|# defaults:|readonly strips MCP/i,
  /`Task`|Task (?:tool|subagent|call)|AskQuestion|SendToUser|subagent_type|run_in_background|cloud_base_branch|cloud agent|agent-transcripts|file_attachments|update_state|\bCanvas\b|Bugbot|create-skill|`\/loop`/i,
  /git\s+worktree\s+remove\b[^\n]*--force|worktree-audit\.sh|when installed|Skipped in Orca|Custom Mode|Plan Mode|Option\+Enter|Alt\+Enter|cost paragraph/i,
]

export function checkPilot(files, corpus, adapter, problems) {
  const remaining = new Set(reviewedTaskLines)
  for (const line of corpus.split(/\r?\n/)) {
    if (/\bCanvas\b|\bupdate_state\b/.test(line) && ![
      'Call `update_state` with target `routine` and action `create`. Set these fields:',
      'If `update_state` shows a confirm card, wait for the user to confirm.',
    ].includes(line)) problems.push('Unmapped upstream tool: ' + line)
    if (/\bTask\b/.test(line) && !remaining.delete(sha256Normalized(line))) problems.push('Unreviewed Task instruction: ' + line)
    if (/Bugbot/i.test(line) && /approv|must pass|require.*merge|merge.*requir/i.test(line)) problems.push('Bugbot cannot gate merging: ' + line)
    for (const [name] of line.matchAll(/\bcontrol-[a-z-]+/g)) {
      if (name !== 'control-notes' && !files.has('skills/' + name + '/SKILL.md')) problems.push('Unmapped verification skill: ' + name)
    }
  }

  if (!/Mandatory verification, independent review and authorization.*BLOCKED/.test(adapter) || /Skipped in Orca/i.test(adapter)) problems.push('Mandatory Orca gates must stop with BLOCKED')
  if (adapter.split('\n').some(line => line.length > 500)) problems.push('Split long adapter instructions for readability')

  const targets = [...LOCAL_SKILLS, ...TEAM_KIT_SKILLS, 'no-comments', 'setup-pstack']
  for (const name of targets) {
    if (!files.has('skills/' + name + '/SKILL.md')) problems.push('Missing bundled target: ' + name)
  }
  for (const path of [...Object.keys(transforms), ...Object.keys(REPLACE), 'skills/control-ui/SKILL.md', 'skills/control-cli/SKILL.md']) {
    const text = files.get(path)?.toString()
    if (!text) {
      problems.push('Missing compiled output: ' + path)
      continue
    }
    for (const pattern of banned) {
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
