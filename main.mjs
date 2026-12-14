import { install, status, summarize, uninstall, upgradeHint } from './skill-placement.mjs'

const actions = { install, status, uninstall }

export default function activate(orca) {
  for (const [name, run] of Object.entries(actions)) {
    const handler = (input) => summarize(run({ dryRun: input?.dryRun === true }), { inOrca: true })
    orca.commands.register(`parkth1026-pstack.${name}`, handler)
    // Why: lets `orca plugin dev request` and a future panel run the same action.
    orca.panels.handle(name, handler)
  }
  try {
    const hint = upgradeHint(status())
    if (hint) orca.log(hint)
  } catch (error) {
    orca.log(`Could not check the installed skills: ${error.message}`)
  }
}
