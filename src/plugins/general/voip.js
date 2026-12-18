// One VoipClient per sock session, cached: the engine is heavy and WA allows one call per account.
import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { VoipClient } from 'baileys';
import fs from 'node:fs';
import path from 'node:path';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Real WhatsApp voice calls: call a number or user, end the call, or check call status.',
  repliedOrigin: 'replied {kind}',
  audioWord: 'audio',
  silenceDownloadFailed: 'silence (media download failed)',
  notConnected: 'Session is not fully connected — VoIP needs an authenticated session.',
  noActiveCall: 'No active call on this session.',
  target: 'target',
  someone: 'someone',
  activeCall: '📞 Active call → *{target}* • state {state} • ~{seconds}s elapsed',
  noCallToEnd: 'No active call to end.',
  ending: '📴 Ending call to *{target}*…',
  usage: 'Invalid format. Usage: `{prefix}call +233XXXXXXXXX [seconds]` — or mention a user, or reply to their message. Reply to an audio/voice note to play it into the call.',
  alreadyActive: 'A call is already active (→ *{target}*). Use `{prefix}endcall` first.',
  booting: '🔄 Booting the VoIP engine (~2–5s, first time only this session)…',
  answered: '✅ *{target}* answered — call is live ({audio}).',
  silent: 'silent',
  playing: 'playing {origin}',
  ringing: '🔔 {target} is ringing…',
  ended: '📴 Call to *{target}* ended ({reason}) — lasted ~{seconds}s.',
  calling: '📞 Calling *{target}* — rings as a real WhatsApp call{audio}. Auto-ends in {seconds}s. `{prefix}endcall` to hang up.',
  willPlay: ' (will play {origin})',
  error: 'VoIP error: {error}',
};

const MIN_SECONDS = 15;
const MAX_SECONDS = 600;
const DEFAULT_SECONDS = 60;

const sessions = new Map();

const isSock = (s) => !!(s && s.authState?.creds && s.authState.keys && s.ws);

async function getVoipSession(sock) {
  let entry = sessions.get(sock);
  if (entry) return entry;
  const voip = new VoipClient({ enableLogs: false });
  await voip.connectWithSocket(sock);
  entry = { voip, call: null };
  sessions.set(sock, entry);
  return entry;
}

function dropVoipSession(sock) {
  const entry = sessions.get(sock);
  if (!entry) return;
  try { entry.voip.disconnect(); } catch {}
  sessions.delete(sock);
}

async function resolveTarget(sock, m, args, groupJid) {
  const mentioned = m.mentionedJid?.[0];
  const fromJid = async (jid) => {
    // A LID is not dialable; resolve it to the real phone first.
    const id = await resolveDisplayIdentity(sock, jid, groupJid);
    return id.number ? { number: id.number, label: id.number ? '+' + id.number : id.label } : null;
  };
  if (mentioned) return await fromJid(mentioned);
  const replied = m.quoted?.sender || m.quoted?.participant;
  if (replied && (String(replied).endsWith('@s.whatsapp.net') || String(replied).includes('@lid'))) {
    return await fromJid(replied);
  }
  const raw = (args.find(a => /^\+?\d{7,15}$/.test(a.replace(/\D/g, '')) && a.replace(/\D/g, '').length >= 7) || '');
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 7) return { number: digits, label: `+${digits}` };
  return null;
}

async function resolveAudioSource(m) {
  const q = m.quoted;
  if (!q) return { source: 'silence', tempPath: null, origin: 'silence' };
  const msg = q.message?.imageMessage ? q.message : q.message;
  const mt = q.mimetype || msg?.audioMessage?.mimetype || msg?.videoMessage?.mimetype || msg?.pttMessage?.mimetype;
  const hasAudio = !!(msg?.audioMessage || msg?.pttMessage || msg?.videoMessage || mt?.startsWith('audio/') || mt?.startsWith('video/'));
  if (!hasAudio) return { source: 'silence', tempPath: null, origin: 'silence' };
  try {
    const buffer = await q.download();
    if (!buffer?.length) throw new Error('empty download');
    const ext = (mt?.split('/')[1] || 'bin').replace(/;.*$/, '').slice(0, 8);
    const tempPath = path.join('/tmp', `voip-audio-${Date.now()}-${Math.random().toString(16).slice(2, 8)}.${ext}`);
    fs.writeFileSync(tempPath, buffer);
    return { source: tempPath, tempPath, origin: fill(TEXT.repliedOrigin, { kind: mt?.split('/')[0] || TEXT.audioWord }) };
  } catch {
    return { source: 'silence', tempPath: null, origin: TEXT.silenceDownloadFailed };
  }
}

export default {
  name: 'call',
  aliases: ['endcall', 'callstatus'],
  category: 'general',
  description: TEXT.description,
  cooldown: 15000,
  execute: async ({ sock, m, prefix, args, commandName }) => {
    const p = prefix || '.';

    try {
      if (!isSock(sock) || !sock.authState?.creds?.me?.id) {
        return await m.reply.error(TEXT.notConnected);
      }

      if (commandName === 'callstatus') {
        const entry = sessions.get(sock);
        if (!entry?.call) return await m.reply.info(TEXT.noActiveCall);
        const call = entry.call;
        const secs = Math.max(0, Math.round((Date.now() - call._startedAt) / 1000));
        return await m.reply.success(
          fill(TEXT.activeCall, { target: call._targetLabel || TEXT.target, state: call.state, seconds: secs })
        );
      }

      if (commandName === 'endcall') {
        const entry = sessions.get(sock);
        if (!entry?.call) return await m.reply.info(TEXT.noCallToEnd);
        const label = entry.call._targetLabel || TEXT.target;
        entry.call.end();
        return await m.reply.success(fill(TEXT.ending, { target: label }));
      }

      const target = await resolveTarget(sock, m, args, m.from);
      if (!target) {
        return await m.reply.error(
          fill(TEXT.usage, { prefix: p })
        );
      }

      const entry = sessions.get(sock);
      if (entry?.call && entry.call.state !== 0 && entry.call.state !== 13) {
        return await m.reply.error(fill(TEXT.alreadyActive, { target: entry.call._targetLabel || TEXT.someone, prefix: p }));
      }

      const secsTok = args.map(a => a.replace(/\D/g, '')).filter(Boolean).find(a => a.length <= 3 && +a >= MIN_SECONDS);
      const seconds = Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, +(secsTok || DEFAULT_SECONDS)));

      const audio = await resolveAudioSource(m);

      if (!sessions.get(sock)) {
        await m.reply.info(TEXT.booting);
      }

      const session = await getVoipSession(sock);
      session.call = null;

      const call = await session.voip.call(target.number, {
        durationMs: seconds * 1000,
        audioSource: audio.source
      });
      call._targetLabel = target.label;
      call._startedAt = Date.now();
      session.call = call;

      const notify = (text) => sock.sendMessage(m.from, { text }).catch(() => {});
      call.on('connected', () => notify(fill(TEXT.answered, { target: target.label, audio: audio.origin === 'silence' ? TEXT.silent : fill(TEXT.playing, { origin: audio.origin }) })));
      call.on('ringing', () => notify(fill(TEXT.ringing, { target: target.label })));
      call.on('ended', (reason) => {
        const dur = Math.round((Date.now() - call._startedAt) / 1000);
        notify(fill(TEXT.ended, { target: target.label, reason, seconds: dur }));
        if (audio.tempPath) { try { fs.unlinkSync(audio.tempPath); } catch {} }
        if (session.call === call) session.call = null;
      });

      return await m.reply.success(
        fill(TEXT.calling, { target: target.label, audio: audio.origin !== 'silence' ? fill(TEXT.willPlay, { origin: audio.origin }) : '', seconds, prefix: p })
      );
    } catch (e) {
      // Drop a stale engine so the next attempt reboots it.
      if (/Not connected|engine|Engine|WASM/i.test(String(e?.message))) dropVoipSession(sock);
      return await m.reply.error(fill(TEXT.error, { error: String(e?.message || e).slice(0, 180) }));
    }
  }
};
