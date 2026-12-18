import capabilities from '../../core/capabilities.js';
import { baileysBridge } from '../../core/baileysBridge.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { getNumbers, getOtps, filterOtps, getCountries } from '../../lib/tempServices.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: '📱 Disposable SMS numbers + live OTP feed. Usage: .tempnumber [list|otps|check]',
  message2: '📱 *TEMP NUMBER*\n\nPublic throwaway SMS numbers — sign up without your real SIM.\n\n`{prefix}tempnumber list [country]` — get numbers\n`{prefix}tempnumber countries` — what\'s available\n`{prefix}tempnumber otps [filter]` — latest OTP feed\n`{prefix}tempnumber check <number>` — OTPs for one number\n\n_All numbers in the pool are currently 🇷🇺 Russia. Shared numbers: any OTP that lands is public — nothing important, ever._',
  message3: '{botName} TEMP NUMBER',
  empty: 'No numbers matched "{value}".',
  empty2: 'No numbers available right now.',
  title: '📱 Temp Numbers{value}',
  message4: 'Number',
  message5: 'Country',
  footer: '{list} available{value} • Omegatech',
  message6: '📱 *TEMP NUMBERS*\n\n{lines}\n\n{list} available{value} · OTP feed: `{prefix}tempnumber otps`',
  message7: '🌍 *AVAILABLE COUNTRIES*\n\n{lines}{value}\n\n`{prefix}tempnumber list <country>`',
  message8: 'Nothing in the feed matches "{term}".',
  message9: 'The OTP feed is empty right now.',
  title2: '📲 Latest OTPs{value}',
  message10: 'Sender',
  message11: 'Time',
  footer2: 'Public feed · Omegatech Temp-number',
  message12: '📲 *LATEST OTPS*\n\n{lines}\n\n{prefix}tempnumber check <number> — one number',
  message13: 'Give a number to watch: `{prefix}tempnumber check +79775594420`',
  empty3: '📭 No OTPs seen for that number in the public feed. It may be quiet — try `{prefix}tempnumber otps` in a minute.',
  message14: '📲 *OTPS FOR +{target}*\n\n{lines}',
  message15: 'Unknown subcommand. Try `{prefix}tempnumber` for help.',
  failed: 'Temp-number failed: {error}',
  filtered: ' (filtered)',
  message: '\n\n_…and {value} more_',
};

const SAMPLE_SIZE = 12;

export default {
  name: 'tempnumber',
  aliases: ['tempno', 'tmpno', 'tempnum'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 6000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const action = args[0]?.toLowerCase();
    const rest = args.slice(1);

    if (!action || action === 'help') {
      return await m.reply.info(
        fill(TEXT.message2, { prefix: p }),
        fill(TEXT.message3, { botName: brand.name })
      );
    }

    await withReactionStatus(m, async () => {
      try {
        if (action === 'list' || action === 'numbers') {
          const term = rest.join(' ').trim().toLowerCase();
          let list = await getNumbers();
          if (term) {
            list = list.filter((n) =>
              [n.country, n.countryCode, n.number].some((v) => String(v).toLowerCase().includes(term))
            );
          }
          if (!list.length) {
            return await m.reply.warn(term ? fill(TEXT.empty, { value: rest.join(' ') }) : TEXT.empty2);
          }
          // Random sample — the pool is huge and the first entries never change
          const pool = list.length <= SAMPLE_SIZE ? list : (() => {
            const picks = [];
            const seen = new Set();
            while (picks.length < SAMPLE_SIZE) {
              const idx = Math.floor(Math.random() * list.length);
              if (seen.has(idx)) continue;
              seen.add(idx);
              picks.push(list[idx]);
            }
            return picks;
          })();

          if (capabilities.richResponse) {
            try {
              return await baileysBridge.sendRichTable(sock, m.from, {
                title: fill(TEXT.title, { value: term ? ` — ${rest.join(' ')}` : '' }),
                headers: [TEXT.message4, TEXT.message5],
                rows: pool.map((n) => [`+${n.number}`, `${n.flag} ${n.country}`]),
                footer: fill(TEXT.footer, { list: list.length.toLocaleString(), value: term ? TEXT.filtered : '' }),
              }, { quoted: m });
            } catch (err) {
              console.warn('[tempnumber] rich table failed, text fallback:', err.message);
            }
          }
          const lines = pool.map((n) => `${n.flag} \`${n.countryCode}${n.number}\` — ${n.country}`);
          return await m.reply(
            fill(TEXT.message6, { lines: lines.join('\n'), list: list.length.toLocaleString(), value: term ? TEXT.filtered : '', prefix: p })
          );
        }

        if (action === 'countries' || action === 'country') {
          const countries = await getCountries();
          const top = countries.slice(0, 20);
          const lines = top.map((c) => `${c.flag} ${c.country} — ${c.count.toLocaleString()}`);
          return await m.reply(
            fill(TEXT.message7, { lines: lines.join('\n'), value: (countries.length > top.length ? fill(TEXT.message, { value: countries.length - top.length }) : ''), prefix: p })
          );
        }

        if (action === 'otps' || action === 'otp' || action === 'feed') {
          const term = rest.join(' ').trim();
          const otps = filterOtps(await getOtps({ limit: 100 }), term).slice(0, SAMPLE_SIZE);
          if (!otps.length) {
            return await m.reply.warn(term ? fill(TEXT.message8, { term }) : TEXT.message9);
          }

          if (capabilities.richResponse) {
            try {
              return await baileysBridge.sendRichTable(sock, m.from, {
                title: fill(TEXT.title2, { value: term ? ` — ${term}` : '' }),
                headers: [TEXT.message4, TEXT.message10, 'OTP', TEXT.message11],
                rows: otps.map((o) => [`${o.flag} ${o.maskedNumber}`, o.sender, o.otp, o.time.split(' ')[1] || o.time]),
                footer: TEXT.footer2,
              }, { quoted: m });
            } catch (err) {
              console.warn('[tempnumber] rich table failed, text fallback:', err.message);
            }
          }
          const lines = otps.map((o) => `${o.flag} \`${o.maskedNumber}\` · *${o.sender}* · \`${o.otp}\` · ${o.time}`);
          return await m.reply(fill(TEXT.message12, { lines: lines.join('\n'), prefix: p }));
        }

        if (action === 'check' || action === 'waitsms') {
          const target = rest.join(' ').replace(/[^0-9+]/g, '').replace(/^\+/, '');
          if (!target || target.length < 6) {
            return await m.reply.warn(fill(TEXT.message13, { prefix: p }));
          }
          const otps = filterOtps(await getOtps({ limit: 100 }), target);
          if (!otps.length) {
            return await m.reply(fill(TEXT.empty3, { prefix: p }));
          }
          const lines = otps.slice(0, 5).map((o) =>
            `*${o.sender}* · \`${o.otp}\` · ${o.time}\n> ${(o.message || '').slice(0, 120)}`
          );
          return await m.reply(fill(TEXT.message14, { target, lines: lines.join('\n\n') }));
        }

        return await m.reply.warn(fill(TEXT.message15, { prefix: p }));
      } catch (err) {
        console.error('[tempnumber]', err.message);
        await m.reply.error(fill(TEXT.failed, { error: err.message }));
      }
    });
  },
};
