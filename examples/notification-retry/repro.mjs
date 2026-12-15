import { sendOnce } from './notify.mjs'

const inbox = new Map()
sendOnce(inbox, 'alice', 'order-7', 1)
sendOnce(inbox, 'alice', 'order-7', 2)
sendOnce(inbox, 'bob', 'order-7', 1)
sendOnce(inbox, 'alice', 'order-8', 1)

const messages = [...inbox.values()]
const attempts = (user, event) => messages
  .filter(m => m.userId === user && m.eventId === event)
  .map(m => m.attempt)

const alice = attempts('alice', 'order-7')
const otherOrders = [attempts('bob', 'order-7'), attempts('alice', 'order-8')]
const keptOthers = otherOrders.every(list => list.length === 1 && list[0] === 1)
const passed = alice.length === 1 && alice[0] === 1 && messages.length === 3 && keptOthers

console.log(`${passed ? 'PASS' : 'FAIL'}  total=${messages.length}  alice/order-7=[${alice}]  others=${keptOthers}`)
if (!passed) process.exitCode = 1
