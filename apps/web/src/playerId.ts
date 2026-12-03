const storageKey = 'thumbsy.playerId';

/**
 * The anonymous Player identifier, generated on this device the first time
 * and kept in local storage. There is no account behind it.
 */
export function playerId(): string {
  const stored = localStorage.getItem(storageKey);
  if (stored) return stored;
  const created = randomUuid();
  localStorage.setItem(storageKey, created);
  return created;
}

// crypto.randomUUID only exists on HTTPS and localhost; a phone testing the
// dev server over the local network has crypto.getRandomValues only.
function randomUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8]! & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'));
  return [
    hex.slice(0, 4),
    hex.slice(4, 6),
    hex.slice(6, 8),
    hex.slice(8, 10),
    hex.slice(10, 16),
  ]
    .map((group) => group.join(''))
    .join('-');
}
