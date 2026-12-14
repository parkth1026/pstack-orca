const POOL_ROLE = 'arena cross-judge pool';

export function summarize({ roles, unavailable = [] }) {
  const down = new Map();
  for (const entry of unavailable) {
    if (!entry || typeof entry !== 'object') continue;
    const { label, seat } = entry;
    if (!Object.hasOwn(roles, label)) continue;
    if (!Number.isInteger(seat) || seat < 1 || seat > roles[label].length) continue;
    if (!down.has(label)) down.set(label, new Set());
    down.get(label).add(seat);
  }

  const ready = [];
  const blocked = [];
  const backups = [];
  for (const label of Object.keys(roles)) {
    const seats = roles[label];
    const failed = down.get(label) ?? new Set();
    const working = seats.length - failed.size;

    if (label === POOL_ROLE) {
      if (working >= 1) {
        ready.push(label);
        if (failed.has(1)) backups.push(label);
      } else {
        blocked.push(label);
      }
      continue;
    }

    if (seats.length >= 1 && failed.size === 0) ready.push(label);
    else blocked.push(label);
  }

  return { ready, blocked, backups };
}
