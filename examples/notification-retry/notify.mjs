export function sendOnce(inbox, userId, eventId, attempt) {
  const key = JSON.stringify([userId, eventId, attempt])
  if (!inbox.has(key)) inbox.set(key, { userId, eventId, attempt })
}
