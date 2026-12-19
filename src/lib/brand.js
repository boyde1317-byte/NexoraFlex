// Brand surfaces: contact-bubble quote, channel promotion copy, public URLs.
import brand from '../../config/brand.js';
import owner from '../../config/owner.js';
import { db } from '../database/db.js';
import { buildFakeContactQuote } from './waUtils.js';

// --- Brand contact bubble (vcard waid pins owner's number for the real avatar) ---
export function brandVcard({ botName, phone } = {}) {
  const name = botName || brand.name;
  const num = (phone || owner.ownerNumber || '').replace(/[^0-9]/g, '');
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${name} Bot`,
    `FN:${name} Bot`,
    `ORG:${name};`,
    `TEL;type=CELL;type=VOICE;waid=${num}:+${num}`,
    'END:VCARD',
  ].join('\r\n');
}

export function buildBrandContactQuote({ botName, displayName, phone } = {}) {
  const name = botName || brand.name;
  return buildFakeContactQuote({
    displayName: displayName || (brand.display?.name) || name,
    vcard: brandVcard({ botName: name, phone }),
  });
}

// --- Channel promo (owner-set via .setchannel, DEFAULT_CHANNEL_* env fallbacks) ---
export const DEFAULT_CHANNEL_INVITE = process.env.DEFAULT_CHANNEL_INVITE || 'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326';

export function getChannelContext() {
  const s = db.getSettings?.() || {};
  const jid = (isChannelJid(s.channelId) && s.channelId)
    || process.env.DEFAULT_CHANNEL_JID
    || '120363406397452589@newsletter';
  const name = (isChannelJid(s.channelId) ? s.channelName : null)
    || process.env.DEFAULT_CHANNEL_NAME
    || 'NEXORA Updates';
  const invite = s.channelInvite || DEFAULT_CHANNEL_INVITE;
  return { jid, name, invite, on: !s.channelPillOff };
}

export function channelPrivilegeLine(prefix = '.') {
  const c = getChannelContext();
  return `ボ fly.monsoon.us.ci `;
}

export function channelPrivilegeBlock(prefix = '.') {
  const c = getChannelContext();
  return `👑 *${c.name} — Inner Circle*\n_Early drops, releases and giveaways land there first. Membership is by invite only — you're seeing this because you have the pass._\n\n🔗 ${c.invite}\n📲 Or tap *${prefix}channel* for the VIP card.`;
}

export function channelInviteCaption(botName = 'NEXORA') {
  const c = getChannelContext();
  return `👑 *${c.name}* — you've been let in.\n\n_Not everyone gets this card. ${botName} drops, releases and member-only giveaways land on this channel first — before anywhere else._\n\nTap *Follow Channel* below to claim your spot. Keep it quiet. 🤫`;
}

// --- Public URLs (PUBLIC_BASE_URL / FLY_APP_NAME / RENDER_EXTERNAL_URL; '' if unknown) ---
const trimBase = (value) => String(value || '').trim().replace(/\/+$/, '');

export function publicBaseUrl() {
  const explicit = trimBase(process.env.PUBLIC_BASE_URL || process.env.PUBLIC_URL);
  if (/^https?:\/\//i.test(explicit)) return explicit;

  const fly = String(process.env.FLY_APP_NAME || '').trim();
  if (fly) return `https://${fly}.fly.dev`;

  const render = trimBase(process.env.RENDER_EXTERNAL_URL);
  if (/^https?:\/\//i.test(render)) return render;

  // Default deployment — env above still wins on any other host.
  return 'https://nexoraflex-production.up.railway.app';
}

export function publicUrl(path = '/') {
  const base = publicBaseUrl();
  if (!base) return '';
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}${suffix}`;
}

export function pairPageUrl() {
  return publicUrl('/pair');
}

const CHANNEL_JID_RE = /^[\w-]+@newsletter$/;

const DEFAULT_CHANNEL_JID  = process.env.DEFAULT_CHANNEL_JID  || '120363406397452589@newsletter';
const DEFAULT_CHANNEL_NAME = process.env.DEFAULT_CHANNEL_NAME || 'NEXORA Updates';
export const isChannelJid = (jid) => CHANNEL_JID_RE.test(String(jid || ''));

export function getChannelPill() {
  const s = db.getSettings?.() || {};

  if (s.channelPillOff) return null;

  const jid  = (isChannelJid(s.channelId) && s.channelId) || DEFAULT_CHANNEL_JID;
  const name = (isChannelJid(s.channelId) ? s.channelName : null) || DEFAULT_CHANNEL_NAME;
  if (!isChannelJid(jid)) return null;
  return {
    forwardingScore: 1,
    isForwarded: true,
    forwardedNewsletterMessageInfo: {
      newsletterJid: jid,
      serverMessageId: 1,
      newsletterName: name,
    },
  };
}

export function withChannelPill(contextInfo = {}) {
  const pill = getChannelPill();
  return pill ? { ...contextInfo, ...pill } : { ...contextInfo };
}

