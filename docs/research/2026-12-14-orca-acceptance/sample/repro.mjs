import {charges} from './ledger.mjs'
const row = (category, id, amount) => Object.freeze({category,id,amount})
const a = row('a:b','c',4)
const b = row('a','b:c',5)
const c = row('a','c',2)
const examples = [[[],0],[[a],4],[[a,b,c],11],[[a,a],4],[[a,b,c,a],11],[[a,row('a:b','c',7),b,b],9]]
let passed = 0
for (const [rows,expected] of examples) {
  const result = charges(Object.freeze(rows))
  if (result !== expected) console.log('expected=%s actual=%s', expected,result)
  else passed++
}
console.log('passed=%d total=%d',passed,examples.length)
process.exitCode = passed === examples.length ? 0 : 1
