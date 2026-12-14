/**
 * imageDelivery.js — how IMAGE-GENERATING commands deliver their output.
 *
 * Scope is deliberately narrow: only commands that create an image with the AI
 * generator route through here (.generateimage / .genimage / .imagine, .logo and
 * its themed shortcuts). Every other image in the bot — memes, galleries, anime,
 * AI answers, cards — keeps its own delivery path untouched.
 *
 * Two modes, switchable at runtime with `.imgdelivery on|off`:
 *
 *   plain (default, ON)
 *     → a real WhatsApp photo: `{ image: buffer, caption }`
 *
 *   rich (OFF)
 *     → an AIRich inlineImage card: the buffer is uploaded to WhatsApp's own
 *       media CDN first (rich cards reference images by URL), then sent as
 *       `{ richResponse: [{ inlineImage: url, imageText: caption }] }`.
 *       If the upload or the card fails, it falls back to the plain photo so
 *       an image is never lost.
 *
 * The mode lives in the settings overrides map (settingsService), so it
 * survives restarts and can also be set through the generic settings surface.
 * The `PLAIN_IMAGES` env var is only the boot default.
 */

import crypto from 'crypto';
import { config } from '../../config/index.js';
import { db } from '../database/db.js';
import { getSetting, setSetting } from './settingsService.js';

export const PLAIN = 'plain';
export const RICH = 'rich';

const SETTING_KEY = 'images.plainDelivery';

/** Which mode are generated images delivered in right now? */
export function getImageDeliveryMode() {
  const value = getSetting(SETTING_KEY, { db, config });
  // Undefined means "never set" — plain is the default, so an unset value is ON.
  return value === undefined ? PLAIN : (value === false ? RICH : PLAIN);
}

/** Switch modes. @returns {{ok: boolean, value?: string, error?: string}} */
export function setImageDeliveryMode(enabled) {
  const res = setSetting(SETTING_KEY, !!enabled, { db, config });
  if (!res.ok) return res;
  return { ok: true, value: res.value === false ? RICH : PLAIN };
}

/** Convenience: is plain-photo delivery active? */
export function isPlainImageDelivery() {
  return getImageDeliveryMode() === PLAIN;
}

/**
 * Upload a generated image buffer to WhatsApp's media CDN so a rich card can
 * reference it by URL. Returns the hosted URL, or null when unavailable.
 */
async function uploadForRichCard(sock, buffer) {
  if (!sock?.waUploadToServer || !Buffer.isBuffer(buffer) || !buffer.length) return null;
  try {
    const fileEncSha256B64 = crypto.createHash('sha256').update(buffer).digest('base64');
    const up = await sock.waUploadToServer(buffer, {
      mediaType: 'image',
      fileEncSha256B64,
      timeoutMs: 15000,
    });
    return up?.mediaUrl || up?.url || (up?.directPath ? 'https://mmg.whatsapp.net' + up.directPath : null);
  } catch (err) {
    console.warn('[imageDelivery] rich upload failed:', err?.message || err);
    return null;
  }
}

/**
 * Send one generated image in the active delivery mode.
 *
 * @param {object} sock      live socket
 * @param {object} m         serialized message (uses m.from)
 * @param {object} opts
 * @param {Buffer|{url: string}} opts.image  generated image bytes (or a URL)
 * @param {string} [opts.caption]
 * @param {object} [opts.sendOptions]        e.g. { quoted: m }
 * @returns {Promise<object>} the socket's send result
 */
export async function sendGeneratedImage(sock, m, { image, caption = '', sendOptions = {} } = {}) {
  const jid = m?.from;
  const plainPayload = { image, caption };

  if (isPlainImageDelivery()) {
    return sock.sendMessage(jid, plainPayload, sendOptions);
  }

  const url = Buffer.isBuffer(image) ? await uploadForRichCard(sock, image) : (image?.url || image);
  if (!url) {
    return sock.sendMessage(jid, plainPayload, sendOptions);
  }

  try {
    return await sock.sendMessage(jid, {
      richResponse: [{ inlineImage: url, imageText: caption }],
    }, sendOptions);
  } catch (err) {
    console.warn('[imageDelivery] rich card failed, sending plain photo:', err?.message || err);
    return sock.sendMessage(jid, plainPayload, sendOptions);
  }
}

export default { getImageDeliveryMode, setImageDeliveryMode, isPlainImageDelivery, sendGeneratedImage };
