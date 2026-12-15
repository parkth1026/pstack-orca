import { autoSync, install, status, summarize, uninstall } from './skill-placement.mjs'
import { detectPortable } from './portable.mjs'

const actions = { install, status, uninstall }

export default function activate(orca) {
  const detect = () => {
    try {
      return detectPortable()
    } catch {
      orca.log('Orca agent discovery unavailable. Keeping registered portable entries. Retry Install when Orca is ready.')
      return []
    }
  }
  let pendingSync = true
  const runAutoSync = () => {
    if (!pendingSync) return
    pendingSync = false
    try {
      const result = autoSync({ detected: detect() })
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
      return summarize(run({ dryRun: input?.dryRun === true, detected: name === 'install' ? detect() : [] }), { inOrca: true })
    }
    orca.commands.register(`parkth1026-pstack.${name}`, handler)
    // Why: lets `orca plugin dev request` and a future panel run the same action.
    orca.panels.handle(name, handler)
  }
}
