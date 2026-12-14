import { autoSync, install, status, summarize, uninstall } from './skill-placement.mjs'

const actions = { install, status, uninstall }

export default function activate(orca) {
  let pendingSync = true
  const runAutoSync = () => {
    if (!pendingSync) return
    pendingSync = false
    try {
      const result = autoSync()
      if (result) orca.log(`Installed or updated pstack skills for detected agents.\n${summarize(result, { inOrca: true })}`)
    } catch (error) {
      orca.log(`Could not auto-sync pstack skills: ${error.message}\nCheck "pstack: Show installed skills and native roles" for details.`)
    }
  }
  const timer = setImmediate(runAutoSync)
  timer.unref?.()
  for (const [name, run] of Object.entries(actions)) {
    const handler = (input) => {
      if (pendingSync) {
        clearImmediate(timer)
        if (name === 'status') runAutoSync()
        else pendingSync = false
      }
      return summarize(run({ dryRun: input?.dryRun === true }), { inOrca: true })
    }
    orca.commands.register(`parkth1026-pstack.${name}`, handler)
    // Why: lets `orca plugin dev request` and a future panel run the same action.
    orca.panels.handle(name, handler)
  }
}
