export function charges(records) {
  const seen = new Map()
  let total = 0

  for (const record of records) {
    let ids = seen.get(record.category)
    if (!ids) {
      ids = new Set()
      seen.set(record.category, ids)
    }

    if (ids.has(record.id)) continue
    ids.add(record.id)
    total += record.amount
  }

  return total
}
