export function summarize(rows) {
  const users = new Map();
  const orderedGroups = [];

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

    let events = users.get(user);
    if (!events) {
      events = new Map();
      users.set(user, events);
    }

    let group = events.get(event);
    if (!group) {
      group = { user, event, state, attempt };
      events.set(event, group);
      orderedGroups.push(group);
    } else if (attempt >= group.attempt) {
      group.attempt = attempt;
      group.state = state;
    }
  }

  return orderedGroups.map(({ user, event, state }) => ({ user, event, state }));
}
