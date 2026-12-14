export function summarize({ roles, unavailable = [] }) {
  const downSeats = new Map();

  for (const failure of unavailable) {
    if (!failure || typeof failure.label !== 'string') continue;
    const { seat } = failure;
    if (!Number.isInteger(seat) || seat < 1) continue;

    let seats = downSeats.get(failure.label);
    if (!seats) downSeats.set(failure.label, (seats = new Set()));
    seats.add(seat);
  }

  const ready = [];
  const blocked = [];
  const backups = [];

  for (const [label, choices] of Object.entries(roles)) {
    const unavailableSeats = downSeats.get(label) ?? new Set();
    const seatCount = Array.isArray(choices) ? choices.length : 0;
    const workingCount = Array.from(
      { length: seatCount },
      (_, index) => index + 1,
    ).filter((seat) => !unavailableSeats.has(seat)).length;

    if (label === 'arena cross-judge pool') {
      if (workingCount > 0) {
        ready.push(label);
        if (unavailableSeats.has(1) && workingCount < seatCount) {
          backups.push(label);
        }
      } else {
        blocked.push(label);
      }
    } else if (seatCount > 0 && workingCount === seatCount) {
      ready.push(label);
    } else {
      blocked.push(label);
    }
  }

  return { ready, blocked, backups };
}
