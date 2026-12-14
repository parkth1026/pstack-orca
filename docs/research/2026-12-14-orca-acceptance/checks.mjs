import assert from 'node:assert/strict'

const row = (user, event, attempt, state) => Object.freeze({ user, event, attempt, state })
const x = row('a:b', 'c', 2, 'fail')
const y = row('a', 'b:c', 0, 'ok')
const keep = ({ user, event, state }) => ({ user, event, state })
const cases = []
const interleaved = [row('p', 'x', 1, 'ok'), row('q', 'y', 1, 'ok'), row('p', 'z', 1, 'ok')]
const inherited = Object.assign(Object.create({}), x)
cases.push([interleaved, interleaved], [[inherited, y], [y]])

export function evaluate(summarize) {
  return cases.map(([input, expected]) => {
    try {
      assert.deepEqual(summarize(Object.freeze(input)), expected.map(keep))
      return true
    } catch (e) {
      if (e.code !== 'ERR_ASSERTION') throw e
      return false
    }
  })
}
