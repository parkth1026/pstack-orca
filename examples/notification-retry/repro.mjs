import { sendOnce } from './notify.mjs'
import { overwrite, keepFirst } from './solutions.mjs'

function replay(send, label = '') {
  const inbox = new Map()
  send(inbox, 'alice', 'order-7', 1)
  send(inbox, 'alice', 'order-7', 2)
  send(inbox, 'bob', 'order-7', 1)
  send(inbox, 'alice', 'order-8', 1)

  const messages = [...inbox.values()]
  const attempts = (user, event) => messages
    .filter(m => m.userId === user && m.eventId === event)
    .map(m => m.attempt)

  const alice = attempts('alice', 'order-7')
  const otherOrders = [attempts('bob', 'order-7'), attempts('alice', 'order-8')]
  const keptOthers = otherOrders.every(list => list.length === 1 && list[0] === 1)
  const passed = alice.length === 1 && alice[0] === 1 && messages.length === 3 && keptOthers

  console.log(`${label}${passed ? 'PASS' : 'FAIL'}  total=${messages.length}  alice/order-7=[${alice}]  others=${keptOthers}`)
  return passed
}

if (process.argv[2] === '--compare') {
  replay(sendOnce, 'current  ')
  replay(overwrite, 'overwrite  ')
  replay(keepFirst, 'keepFirst  ')
} else if (!replay(sendOnce)) {
  process.exitCode = 1
}
