import { sendBrandSheet, renderSections } from '../../lib/brandSheet.js';
import brand from '../../../config/brand.js';
import owner from '../../../config/owner.js';
import { config } from '../../../config/index.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Interactive brand card with a full-screen brand details sheet.',
  services: [
    'WhatsApp Bot Framework',
    'Automation & Digital Solutions',
    'Custom Command Development',
  ],
  values: [
    'Innovation · Simplicity · Reliability',
    'Community-Driven',
  ],
  teamLine: '{name} — Founder & Developer',
  whatsappLine: 'WhatsApp: wa.me/{username}',
  groupLine: 'Group: {link}',
  channelLine: 'Channel: {link}',
  sheetFooter: '{sections}\n\n_Powered by {botName} — {signature}_',
  body: '» *{botName}*\n  › {description}\n\n» *Your Tech Hub*\n  › Bots · Automation · Digital Solutions\n\n_Tap the button below for full details._',
  renderAction: 'Rendering the brand card',
  headings: {
    whoWeAre: 'Who We Are', whatWeDo: 'What We Do', stack: 'Our Stack',
    team: 'Our Team', mission: 'Mission', values: 'Values', connect: 'Connect With Us',
  },
};

export default {
  name: 'brand',
  aliases: ['brandcard'],
  category: 'general',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ sock, m }) => {
    try {
      const d            = brand.display || {};
      const displayName  = d.name || brand.name;
      // The bot's own JID is the dependable number; config falls back to zeros
      // when PAIRING_PHONE/OWNER_NUMBERS are unset in production.
      const sessionNum   = (sock?.user?.id || '').split(':')[0].split('@')[0].replace(/\D/g, '');
      const ownerNum     = (owner.ownerNumber || '').replace(/[^0-9]/g, '');
      const phone        = sessionNum || (/^0+$/.test(ownerNum) ? '' : ownerNum);
      const groupLink    = process.env.BRAND_GROUP_LINK
        || 'https://chat.whatsapp.com/GUgEw0Nd6CeEEmX7AQwnoQ';
      const channelLink  = process.env.BRAND_CHANNEL_LINK
        || `https://whatsapp.com/channel/${(config.channelJid || '').replace('@newsletter', '')}`;
      const websiteLink  = process.env.BRAND_WEBSITE || brand.contact?.link || `https://wa.me/${phone}`;

      const sections = [
        { heading: displayName, lines: [d.description || brand.description] },
        {
          heading: TEXT.headings.whoWeAre,
          lines: [
            `${d.core || brand.core} · ${d.engine || brand.engine}`,
            `${d.ui || brand.ui} · ${d.plugins || brand.plugins}`,
          ],
        },
        {
          heading: TEXT.headings.whatWeDo,
          lines: [
            TEXT.services[0],
            TEXT.services[1],
            TEXT.services[2],
          ],
        },
        {
          heading: TEXT.headings.stack,
          lines: [
            `${displayName} — v${brand.version}`,
            `${d.security || brand.security} · ${d.ai || brand.ai}`,
          ],
        },
        { heading: TEXT.headings.team, lines: [fill(TEXT.teamLine, { name: owner.ownerName })] },
        { heading: TEXT.headings.mission, lines: [d.tagline || brand.tagline] },
        {
          heading: TEXT.headings.values,
          lines: TEXT.values,
        },
        {
          heading: TEXT.headings.connect,
          lines: [
            fill(TEXT.whatsappLine, { username: brand.contact?.username || phone }),
            fill(TEXT.groupLine, { link: groupLink }),
            fill(TEXT.channelLine, { link: channelLink }),
          ],
        },
      ];

      const description = fill(TEXT.sheetFooter, {
        sections: renderSections(sections), botName: displayName,
        signature: d.signature || brand.signature,
      });

      const body = fill(TEXT.body, {
        botName: displayName, description: d.description || brand.description,
      });

      await sendBrandSheet(sock, m.from, {
        title: displayName,
        body,
        description,
        cta: 'brand',
        websiteUrl: websiteLink,
        phone,
        quoted: m,
      });
    } catch (err) {
      console.error('[brand] Error:', err);
      return await m.reply.error(fill(strings.common.failedAction, { action: TEXT.renderAction, error: err.message }));
    }
  },
};
