import { getHeat } from '../../lib/runtime.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'When this group is actually alive — hourly activity chart, peak hours, and top talkers. Usage: .heatchart',
  message: 'This one needs a group — it charts the chat\'s activity.',
  message2: 'HEATCHART',
  empty: 'No activity recorded yet since the bot started. Charts build as people talk — try again later.',
  message3: '    12am        6am        noon       6pm\n    {value}',
  message4: '{value} {value2} — {count} msgs',
  message5: '_nobody yet_',
  message6: '🔥 *GROUP HEATMAP*\n\n{chart}\n\n{days}\n\n⏰ *Peak hour:* {value} ({value2} msgs)\n💀 *Dead zone:* {value3}\n📅 *Busiest day:* {value4}\n💬 *Messages:* {total} from {activeUsers} people\n\n🏆 *Top talkers*\n{talkerLines}\n\n_Rolling window since the bot\'s last boot — buckets reset daily._',
  footer: '{prefix}heatchart • {prefix}menu for more',
  label: '📋 Copy Stats',
  note: '{deadLen}h stretch starting {value}',
  noneThisGroupNever: 'none — this group never sleeps 👻',
};

const BAR = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function hourBars(hours) {
  const max = Math.max(...hours, 1);
  return hours
    .map((n, h) => (n === 0 ? '·' : BAR[Math.min(BAR.length - 1, Math.ceil((n / max) * BAR.length) - 1)]))
    .join('');
}

function fmtHour(h) {
  const ampm = h < 12 ? 'am' : 'pm';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}${ampm}`;
}

function shortName(phone) {
  const num = String(phone).split('@')[0].split(':')[0];
  return `+${num.slice(-4)}`;
}

export default {
  name: 'heatchart',
  aliases: ['heat', 'activity'],
  category: 'group',
  description: TEXT.description,
  cooldown: 8000,
  async execute({ m, sock, prefix }) {
    const p = prefix || '.';
    if (!m.isGroup) {
      return await m.reply.info(TEXT.message, TEXT.message2);
    }

    const heat = getHeat(m.from);
    if (!heat || heat.total === 0) {
      return await m.reply.info(
        TEXT.empty,
        TEXT.message2
      );
    }

    const maxHour = heat.hours.indexOf(Math.max(...heat.hours));
    const peakHours = heat.hours.map((n, h) => ({ n, h })).filter(x => x.n > 0).sort((a, b) => b.n - a.n);
    // Longest zero-run = dead stretch (wrap around midnight)
    let deadStart = -1, deadLen = 0, cur = 0, curStart = -1;
    for (let i = 0; i < 48; i++) {
      const h = i % 24;
      if (heat.hours[h] === 0) {
        if (cur === 0) curStart = h;
        cur++;
        if (cur > deadLen) { deadLen = cur; deadStart = curStart; }
      } else {
        cur = 0;
      }
    }
    const busiestDay = heat.days.indexOf(Math.max(...heat.days));
    const total = heat.total.toLocaleString();

    const chart =
      fill(TEXT.message3, { value: hourBars(heat.hours) });

    const days =
      DAY_NAMES.map((d, i) => `${d} ${'▁▂▃▄▅▆▇█'.slice(0, Math.min(8, Math.ceil((heat.days[i] / Math.max(...heat.days, 1)) * 8))) || '·'} ${heat.days[i]}`).join('\n');

    const topTalkers = heat.top.slice(0, 5);
    const talkerLines = topTalkers.length
      ? topTalkers.map((u, i) => fill(TEXT.message4, { value: i === 0 ? '👑' : `${i + 1}.`, value2: shortName(u.phone), count: u.count })).join('\n')
      : TEXT.message5;

    const text =
      fill(TEXT.message6, { chart, days, value: fmtHour(maxHour), value2: heat.hours[maxHour].toLocaleString(), value3: deadLen > 0 ? fill(TEXT.note, { deadLen, value: fmtHour(deadStart) }) : TEXT.noneThisGroupNever, value4: DAY_NAMES[busiestDay], total, activeUsers: heat.activeUsers, talkerLines });

    try {
      const sent = await copyResultCard(sock, m.from, {
        text,
        footer: fill(TEXT.footer, { prefix: p }),
        copyLabel: TEXT.label,
        copyValue: text.replace(/\*/g, ''),
      }, { quoted: m });
      if (sent) return;
    } catch (err) {
      console.warn('[heatchart] card failed, plain fallback:', err.message || err);
    }
    await m.reply(text.replace(/^🔥 /, '🔥 '));
  },
};
