const pool = 'arena cross-judge pool'

export function summarize({ roles, unavailable = [] }) {
  const failures = new Map()
  for (const { label, seat } of unavailable) {
    if (!Object.hasOwn(roles, label)) continue
    if (!Number.isInteger(seat) || seat < 1 || seat > roles[label].length) continue
    if (!failures.has(label)) failures.set(label, new Set())
    failures.get(label).add(seat)
  }

  const ready = []
  const blocked = []
  const backups = []
  for (const [label, choices] of Object.entries(roles)) {
    const failed = failures.get(label)
    const count = failed?.size ?? 0
    const usable = label === pool ? choices.length > count : choices.length > 0 && count === 0
    if (!usable) {
      blocked.push(label)
      continue
    }
    ready.push(label)
    if (label === pool && failed?.has(1)) backups.push(label)
  }
  return { ready, blocked, backups }
}
