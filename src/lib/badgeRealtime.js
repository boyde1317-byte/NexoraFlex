import fs from 'node:fs';
import path from 'node:path';
import { prepareWAMessageMedia } from 'baileys';

const statePath = path.join(process.cwd(), 'data', 'badge-realtime.json');
let state = { enabled: false, sticker: null };
try { state = { ...state, ...JSON.parse(fs.readFileSync(statePath, 'utf8')) }; } catch {}

export function setBadge(enabled, stickerBuffer) {
  if (enabled !== undefined) state.enabled = enabled;
  if (stickerBuffer) state.sticker = stickerBuffer.toString('base64');
  try { fs.writeFileSync(statePath, JSON.stringify(state)); } catch {}
  return state;
}
export function badgeState() { return { enabled: state.enabled, hasSticker: !!state.sticker }; }

export async function maybeBadgeReaction(sock, m) {
  try {
    if (!state.enabled || !state.sticker) return;
    if (!m || m.fromMe || m.key?.fromMe) return;
    if (String(m.command || '').toLowerCase() === 'badgerealtime') return;
    const chat = m.from || m.key?.remoteJid;
    if (!chat || chat.endsWith('@broadcast') || !m.key?.id || !m.message) return;
    if (['reactionMessage', 'protocolMessage', 'pollUpdateMessage', 'senderKeyDistributionMessage'].includes(m.type)) return;
    const sticker = Buffer.from(state.sticker, 'base64');
    if (!sticker.length || typeof sock.waUploadToServer !== 'function') return;
    const prepared = await prepareWAMessageMedia({ sticker }, { upload: sock.waUploadToServer });
    if (!prepared?.stickerMessage) return;
    await sock.relayMessage(chat, {
      messageContextInfo: {
        messageAssociation: { associationType: 11, parentMessageKey: { ...m.key, remoteJid: chat }, messageIndex: 0 },
      },
      stickerMessage: prepared.stickerMessage,
    }, {});
  } catch (e) {
    console.error('[BADGEREALTIME]', e.message || e);
  }
}
