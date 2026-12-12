
/**
 * Which companion device the session registers as.
 *
 * The browser tuple is part of the registered device, not a cosmetic header:
 * changing it while an existing session is loaded makes the server see a device
 * it never issued creds for, and the handshake stalls instead of failing
 * cleanly. So this is opt-in and it REQUIRES a fresh session:
 *
 *   WA_BROWSER=android   phone-class companion (the only class WhatsApp still
 *                        fans view-once out to) — delete /app/data/session and
 *                        re-pair. Rejected on WhatsApp Business accounts.
 *   WA_BROWSER=web       ubuntu/Chrome, the old web-class default
 *   (unset)              macOS/Safari, what this bot has always paired with
 */
export const resolveBrowser = (Browsers) => {
  const choice = String(process.env.WA_BROWSER || '').trim().toLowerCase();
  if (choice === 'android') return Browsers.android(process.env.WA_BROWSER_VERSION || '13');
  if (choice === 'web' || choice === 'ubuntu') return Browsers.ubuntu('Chrome');
  return Browsers.macOS('Safari');
};
