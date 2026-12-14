export function summarize(rows) {
  const groups = new Map();

  for (const row of rows) {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) continue;

    const prototype = Object.getPrototypeOf(row);
    if (prototype !== Object.prototype && prototype !== null) continue;

    const { user, event, attempt, state } = row;
    if (
      typeof user !== 'string' || user.length === 0 ||
      typeof event !== 'string' || event.length === 0 ||
      !Number.isSafeInteger(attempt) || attempt < 0 ||
      (state !== 'ok' && state !== 'fail')
    ) continue;

    let events = groups.get(user);
    if (!events) {
      events = new Map();
      groups.set(user, events);
    }

    const previous = events.get(event);
    if (!previous || attempt >= previous.attempt) {
      events.set(event, { user, event, state, attempt });
    }
  }

  return Array.from(groups.values(), events =>
    Array.from(events.values(), ({ user, event, state }) => ({ user, event, state }))
  ).flat();
}
