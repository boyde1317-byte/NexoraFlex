import { Providers } from '../../lib/webClient.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Get current time for a timezone.',
  worldTimeOffsetAbbreviation: '🕒 *WORLD TIME: {timezone}*\n\n{formatted}\n\n*Offset:* {utcOffset}\n*Abbreviation:* {abbreviation}',
  worldClockFooter: 'NEXORA • World Clock',
  copyTime: '📋 Copy Time',
  failed: 'Failed to fetch time for {timezone}: {error}',
};

export default {
  name: 'time',
  category: 'web',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args }) => {
    const timezone = args[0] || 'UTC';
    
    try {
      const data = await Providers.time(timezone);
      if (data.error) throw new Error(data.error);
      
      const date = new Date(data.datetime);
      const formatted = date.toLocaleString('en-US', { timeZone: data.timezone, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      
      const text = fill(TEXT.worldTimeOffsetAbbreviation, { timezone: data.timezone, formatted: formatted, utcOffset: data.utc_offset, abbreviation: data.abbreviation });

      await copyResultCard(sock, m.from, {
        text,
        footer: TEXT.worldClockFooter,
        copyLabel: TEXT.copyTime,
        copyValue: formatted
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { timezone: timezone, error: err.message }));
    }
  }
};
