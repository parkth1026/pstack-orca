import assert from 'node:assert/strict'

const judge = 'arena cross-judge pool'
const team = 'arena runners'
const fail = (label, ...numbers) => numbers.map(seat => ({label,seat}))
const cases = [
  [{roles:{a:['codex'], [team]:['a','b'], [judge]:['x','y']}}, ['a',team,judge], [], []],
  [{roles:{a:['x'], [team]:['a','b'], [judge]:['x','y']},unavailable:[...fail(team,2),...fail(judge,2)]}, ['a',judge], [team], []],
  [{roles:{[team]:['a','b'], [judge]:['x','y','z']},unavailable:[...fail(judge,1,1,2),...fail(team,0,3,1.25,'2'),...fail('unknown',1)]}, [team,judge], [], [judge]],
  [{roles:{[judge]:[], a:[], z:['ok']},unavailable:[]}, ['z'], [judge,'a'], []],
  [{roles:{a:['x'], [judge]:['a','b']},unavailable:[...fail(judge,2,1),...fail('a',1,1)]}, [], ['a',judge], []],
  [{roles:{z:['a'],b:['b'],[judge]:['c','d'],a:['a'],c:['e']},unavailable:[...fail('c',1),...fail('z',1),...fail(judge,1)]}, ['b',judge,'a'], ['z','c'], [judge]],
  [{roles:{[team]:['x','x','y'], [judge]:['x','x']},unavailable:[...fail(team,2),...fail(judge,1)]}, [judge], [team], [judge]],
  [{roles:{},unavailable:fail('missing',1)}, [], [], []],
]
const names = process.argv.slice(2)
for (const name of names.length ? names : ['one','two','final']) {
  assert(['one','two','final'].includes(name))
  const {summarize} = await import('./' + name + '/summary.mjs')
  for (const [input,ready,blocked,backups] of cases) {
    const plan = structuredClone(input)
    assert.deepEqual(summarize(plan), {ready,blocked,backups})
    assert.deepEqual(plan,input)
  }
  console.log(name + ' ' + cases.length + '/' + cases.length + ' passed')
}
