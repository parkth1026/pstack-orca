import { autoUpdate, install, status, summarize, uninstall } from './skill-placement.mjs'

const actions = { install, status, uninstall }

export default function activate(orca) {
  for (const [name, run] of Object.entries(actions)) {
    const handler = (input) => summarize(run({ dryRun: input?.dryRun === true }))
    orca.commands.register(`pstack.${name}`, handler)
    // Why: lets `orca plugin dev request` and a future panel run the same action.
    orca.panels.handle(name, handler)
  }
  // Why here: Orca updates this plugin's files and runs nothing of it, so the skills the agents read stay at the
  // old version until someone runs the install command. The worker starting is the first moment the new files run.
  // Why after the commands, and caught: a failed update must leave them registered, so the user can run install.
  try {
    const result = autoUpdate()
    if (result) orca.log(`Updated the installed skills to the version this plugin ships.\n${summarize(result)}`)
  } catch (error) {
    orca.log(`Could not update the installed skills: ${error.message}\nRun "pstack: Install or update skills for my agents".`)
  }
}
