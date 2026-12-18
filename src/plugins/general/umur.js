import crypto from 'crypto';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Show your age and days until your next birthday.',
  usage: '📌 *Usage:* {prefix}age 2/2/2010',
  detail: '🎂 Age: {years}y {months}mo {days}d | 📅 Born: {born} | ⏳ Lived: {lived} days | 🎉 Next birthday: in {nextDays} days ({nextMonths} months) | Next year: {nextAge} years old | © {botName}',
  plain: '🎂 *Age: {years} years, {months} months, {days} days*\n📅 Born: {born}\n⏳ Lived: {lived} days\n🎉 Next birthday: in {nextDays} days ({nextMonths} months)\nNext year: {nextAge} years old',
  cardTitle: '{years} Years, {months} Months',
  cardSubtitle: 'Next birthday in {days} days',
  cardSecondary: 'Lived {days} days • © {botName}',
  entityText: '# {{social_entity_1}}See Remaining Age & Birthday\u0000{{/social_entity_1}} ',
  entityName: '{days} days until birthday',
};

export default {
  name: 'age',
  aliases: ['birthday'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix }) => {
    if (!args[0]) return m.reply(fill(TEXT.usage, { prefix: prefix || '.' }));

    const input = args[0];
    let d;
    let mo;
    let y;
    if (input.includes('/')) {
      const p = input.split('/');
      d = parseInt(p[0], 10); mo = parseInt(p[1], 10); y = parseInt(p[2], 10);
    } else if (input.includes('-')) {
      const p = input.split('-');
      d = parseInt(p[0], 10); mo = parseInt(p[1], 10); y = parseInt(p[2], 10);
    } else {
      y = parseInt(input, 10); d = 2; mo = 2;
    }
    if (!y || !mo || !d || mo < 1 || mo > 12 || d < 1 || d > 31) {
      return m.reply(fill(TEXT.usage, { prefix: prefix || '.' }));
    }

    const birth = new Date(y, mo - 1, d);
    const now = new Date();
    let tahun = now.getFullYear() - birth.getFullYear();
    let bulan = now.getMonth() - birth.getMonth();
    let hari = now.getDate() - birth.getDate();
    if (hari < 0) { bulan--; hari += 30; }
    if (bulan < 0) { tahun--; bulan += 12; }

    const totalHari = Math.floor((now - birth) / (1000 * 60 * 60 * 24));

    let nextBD = new Date(now.getFullYear(), mo - 1, d);
    if (nextBD < now) nextBD.setFullYear(now.getFullYear() + 1);
    const sisaHari = Math.ceil((nextBD - now) / (1000 * 60 * 60 * 24));
    const sisaBulan = Math.floor(sisaHari / 30);

    const IMAGE_URL = 'https://files.catbox.moe/qnof82.jpg';

    const detailFullName = fill(TEXT.detail, { years: tahun, months: bulan, days: hari, born: `${d}/${mo}/${y}`, lived: totalHari, nextDays: sisaHari, nextMonths: sisaBulan, nextAge: tahun + 1, botName: brand.name });
    const plainText = fill(TEXT.plain, { years: tahun, months: bulan, days: hari, born: `${d}/${mo}/${y}`, lived: totalHari, nextDays: sisaHari, nextMonths: sisaBulan, nextAge: tahun + 1 });

    const richMsg = {
      messageType: 1,
      submessages: [],
      unifiedResponse: {
        data: Buffer.from(JSON.stringify({
          sections: [
            {
              view_model: {
                primitives: [{
                  title: fill(TEXT.cardTitle, { years: tahun, months: bulan }),
                  subtitle: fill(TEXT.cardSubtitle, { days: sisaHari }),
                  secondary_subtitle: fill(TEXT.cardSecondary, { days: totalHari, botName: brand.name }),
                  image: { url: IMAGE_URL, mime_type: 'image/jpeg' },
                  entity_id: '123456',
                  entity_url: 'https://wa.me/',
                  entity_type: 'WEBSITE',
                  action_type: 'OPEN_URL',
                  is_verified: true,
                  __typename: 'GenAICompactEntityPrimitive',
                }],
                __typename: 'GenAIActionRowLayoutViewModel',
              },
            },
            {
              view_model: {
                primitives: [{ type: 'HORIZONTAL_LINE', __typename: 'GenAIDividerPrimitive' }],
                __typename: 'GenAIVStackLayoutViewModel',
              },
            },
            {
              view_model: {
                primitives: [
                  { __typename: 'GenAISpacerPrimitive' },
                  {
                    text: TEXT.entityText,
                    inline_entities: [{
                      key: 'social_entity_1',
                      metadata: {
                        __typename: 'GenAISocialEntityItem',
                        entity_id: `${tahun}`,
                        entity_name: fill(TEXT.entityName, { days: sisaHari }),
                        entity_full_name: detailFullName,
                        entity_picture_url: IMAGE_URL,
                        entity_url: 'https://wa.me/',
                        entity_type: 'IG_PROFILE',
                        is_verified: true,
                      },
                    }],
                    __typename: 'GenAIMarkdownTextUXPrimitive',
                  },
                  { __typename: 'GenAISpacerPrimitive' },
                ],
                __typename: 'GenAIActionRowLayoutViewModel',
              },
            },
          ],
        })).toString('base64'),
      },
      contextInfo: { isForwarded: true, forwardOrigin: 4 },
    };

    try {
      await sock.relayMessage(m.from, {
        messageContextInfo: {
          deviceListMetadata: {},
          deviceListMetadataVersion: 2,
          messageSecret: crypto.randomBytes(32),
          botMetadata: { messageDisclaimerText: '', botResponseId: crypto.randomUUID() },
        },
        botForwardedMessage: { message: { richResponseMessage: richMsg } },
      }, {});
    } catch (err) {
      console.warn('[umur] rich card relay failed, plain fallback:', err?.message);
      await m.reply(plainText);
    }
  },
};
