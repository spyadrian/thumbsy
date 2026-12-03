const storageKey = 'thumbsy.playerId';

/**
 * The anonymous Player identifier, generated on this device the first time
 * and kept in local storage. There is no account behind it.
 */
export function playerId(): string {
  const stored = localStorage.getItem(storageKey);
  if (stored) return stored;
  const created = crypto.randomUUID();
  localStorage.setItem(storageKey, created);
  return created;
}
