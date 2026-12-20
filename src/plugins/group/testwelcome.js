import sharp from 'sharp';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';
import { resolveDisplayIdentity } from '../../lib/identity.js';

// Edit text here
const TEXT = {
  description: 'Render a test welcome card for a member. Usage: .one @user (group only)',
  error: 'fetch {status} for {url}',
  caption: '🚀 *WELCOME - {botName}*\n\n> 👋 Welcome @{number}!\n> 📞 Number: +{number}\n> 🎉 Hope you enjoy your stay in the group!\n\n© {botName} - @moonson3',
  message: '❌ Error: {error}',
};

const OWNER_NUMBER = '233554213856';

async function getBuffer(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(fill(TEXT.error, { status: res.status, url }));
  return Buffer.from(await res.arrayBuffer());
}

function circleSvg(size) {
  return Buffer.from(
    `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#ffffff"/></svg>`
  );
}

async function makeCircleAvatar(ppBuffer) {
  const resized = await sharp(ppBuffer).resize(350, 350, { fit: 'cover' }).png().toBuffer();
  return sharp(resized)
    .composite([{ input: circleSvg(350), blend: 'dest-in' }])
    .png()
    .toBuffer();
}

async function blankAvatar() {
  const svg = Buffer.from(
    '<svg width="350" height="350"><circle cx="175" cy="175" r="175" fill="#2a2a35"/></svg>'
  );
  return sharp(svg).png().toBuffer();
}

async function createWelcome(ppBuffer, label) {
  const avatar = ppBuffer ? await makeCircleAvatar(ppBuffer) : await blankAvatar();
  const textSvg = Buffer.from(
    `<svg width="1080" height="1080" xmlns="http://www.w3.org/2000/svg">`
    + `<circle cx="540" cy="445" r="200" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="4"/>`
    + `<text x="540" y="730" font-family="sans-serif" font-size="64" font-weight="bold" fill="#ffffff" text-anchor="middle">${label}</text>`
    + `<text x="540" y="790" font-family="sans-serif" font-size="32" fill="#ffffff" text-anchor="middle">WELCOME TO GROUP</text>`
    + `<text x="20" y="1055" font-family="sans-serif" font-size="16" fill="#ffffff">NEXORA MD | @moonson3</text>`
    + `</svg>`
  );
  return sharp({
    create: { width: 1080, height: 1080, channels: 3, background: { r: 11, g: 11, b: 18 } },
  })
    .composite([
      { input: avatar, left: 365, top: 270 },
      { input: textSvg, left: 0, top: 0 },
    ])
    .jpeg()
    .toBuffer();
}

export default {
  name: 'testwelcome',
  aliases: ['one'],
  category: 'group',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock }) => {
    if (!m.isGroup) return m.reply(strings.permissions.groupOnly);

    try { await m.react('🔥'); } catch (_) {}

    try {
      const who = m.mentionedJid?.[0] || m.sender;
      const identity = await resolveDisplayIdentity(sock, who, m.from).catch(() => null);
      const number = identity?.number || (who.endsWith('@lid') ? null : who.split('@')[0].split(':')[0]);
      const label = identity?.username ? `@${identity.username}` : number ? `+${number}` : '@member';

      let ppBuffer = null;
      try {
        const ppUrl = await sock.profilePictureUrl(who, 'image');
        ppBuffer = await getBuffer(ppUrl);
      } catch (_) {
        ppBuffer = null; // blank circle avatar
      }

      const welcomeImg = await createWelcome(ppBuffer, label);

      await sock.sendMessage(m.from, {
        image: welcomeImg,
        caption: fill(TEXT.caption, { number: label.replace(/^[@+]/, ''), botName: brand.name }),
        mentions: [who],
      }, { quoted: m });

      try { await m.react('✅'); } catch (_) {}
    } catch (e) {
      console.error('[testwelcome]', e);
      try { await m.react('❌'); } catch (_) {}
      return m.reply(fill(TEXT.message, { error: e.message }));
    }
  },
};
