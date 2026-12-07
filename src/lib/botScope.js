/**
 * Return a stable namespace for state that must not leak between connected
 * NEXORA bots. Extra sessions expose their pairing phone; the main socket uses
 * its authenticated JID. The fallback is only used before authentication.
 */
export function getBotScope(sock) {
  const raw = sock?._nexoraSessionPhone || sock?.user?.id || '';
  const value = String(raw)
    .split(':')[0]
    .split('@')[0]
    .replace(/[^0-9A-Za-z_-]/g, '');

  return value || 'main';
}

export default getBotScope;
