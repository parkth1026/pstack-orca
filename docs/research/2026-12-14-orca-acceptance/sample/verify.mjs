import assert from 'node:assert/strict'
const row = (user, event, attempt, state) => Object.freeze({user, event, attempt, state})
const x = row('a:b', 'c', 2, 'fail')
const y = row('a', 'b:c', 0, 'ok')
const z = row('__proto__', 'constructor', 1, 'ok')
const keep = ({user, event, state}) => ({user, event, state})
const cases = [
  [[], []],
  [[x,y,z], [x,y,z]],
  [[z,y,x,row('a:b','c',1,'ok')], [z,y,x]],
  [[x,y,row('a:b','c',2,'ok')], [{...x,state:'ok'},y]],
  [[null,[],0,{},row('', 'a', 0, 'ok'), row('a','',0,'ok'),row(1,'e',0,'ok')], []],
  [[x,...[-1,0.5,'9',2**53,Infinity,NaN].map(n=>row('a:b','c',n,'ok')),row('a:b','c',3,'pending')],[x]],
  [[row('一','二',0,'ok'),y,row('一','二',1,'fail')],[row('一','二',1,'fail'),y]],
  [[row('p','q',1,'fail'),row('p','q',5,'ok'),row('p','q',4,'fail')],[row('p','q',5,'ok')]],
]
for (const file of process.argv.slice(2)) {
  const {summarize} = await import('./'+file)
  for (const [rows, expected] of cases) assert.deepEqual(summarize(Object.freeze(rows)),expected.map(keep))
  console.log(file, cases.length, 'cases passed')
}
