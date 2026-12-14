export function summarize(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) continue;
    const { user, event, attempt, state } = row;
    if (typeof user !== 'string' || user === '') continue;
    if (typeof event !== 'string' || event === '') continue;
    if (!Number.isSafeInteger(attempt) || attempt < 0) continue;
    if (state !== 'ok' && state !== 'fail') continue;

    let byEvent = groups.get(user);
    if (!byEvent) {
      byEvent = new Map();
      groups.set(user, byEvent);
    }
    const cur = byEvent.get(event);
    if (!cur) {
      byEvent.set(event, { user, event, state, attempt });
    } else if (attempt >= cur.attempt) {
      cur.attempt = attempt;
      cur.state = state;
    }
  }

  const out = [];
  for (const byEvent of groups.values()) {
    for (const g of byEvent.values()) {
      out.push({ user: g.user, event: g.event, state: g.state });
    }
  }
  return out;
}
