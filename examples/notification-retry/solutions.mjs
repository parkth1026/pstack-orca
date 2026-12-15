export function overwrite(inbox, userId, eventId, attempt) {
  const key = JSON.stringify([userId, eventId])
  inbox.set(key, { userId, eventId, attempt })
}

export function keepFirst(inbox, userId, eventId, attempt) {
  const key = JSON.stringify([userId, eventId])
  if (!inbox.has(key)) inbox.set(key, { userId, eventId, attempt })
}
