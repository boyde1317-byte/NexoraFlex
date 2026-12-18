import { middlewareRegistry, rateLimiter } from '../../handlers/middleware.js';
import { sendInfoCard } from '../../lib/infoCard.js';
import { config } from '../../../config/index.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Shows registered middleware pipeline and rate-limiter status.",
  rateLimiterMapCleared: "✅ Rate limiter map cleared.",
  middlewarePipelineCountMiddlewares: `🔧 *Middleware Pipeline*
{count} middlewares registered`,
  registeredMiddlewares: `*»* *REGISTERED MIDDLEWARES*
`,
  padStartName: `  › [{padStart}] {name}
`,
  rateLimiter: `
*»* *RATE LIMITER*
`,
  countMiddlewares: "{count} middlewares",
  reset: "🔄 Reset",
  menu: "☰ Menu",
};

export default {
  name:        'middleware',
  aliases:     ['mw', 'pipeline'],
  category:    'owner',
  description: TEXT.description,
  cooldown:    2000,
  permissions:  { owner: true },

  execute: async ({ sock, m, args }) => {
    const p = config.prefix[0] || '.';
    const sub = (args && args[0]) || '';

    if (sub === 'reset' || sub === 'clear') {
      rateLimiter.reset();
      return await sock.sendMessage(m.from, {
        text: TEXT.rateLimiterMapCleared,
      }, { quoted: m });
    }

    const middlewares = middlewareRegistry.getMiddlewares();

    const bodyText =
      fill(TEXT.middlewarePipelineCountMiddlewares, { count: middlewares.length });

    let footerText =
      TEXT.registeredMiddlewares;

    for (const mw of middlewares) {
      footerText += fill(TEXT.padStartName, { padStart: String(mw.priority).padStart(2, ' '), name: mw.name });
    }

    footerText +=
      TEXT.rateLimiter +
      `  \u203A *Max:* ${rateLimiter.max} per ${rateLimiter.windowMs / 1000}s\n` +
      `  \u203A *Window:* ${rateLimiter.windowMs}ms\n\n` +
      `*»* *SUB-COMMANDS*\n` +
      `  \u203A ${p}middleware reset \u2014 clear rate limiter\n` +
      `  \u203A ${p}middleware list \u2014 show this list`;

    return await sendInfoCard(sock, m.from, {
      body:     bodyText,
      footer:   footerText,
      subtitle: fill(TEXT.countMiddlewares, { count: middlewares.length }),
      buttons:  [
        { displayText: TEXT.reset,  id: `${p}middleware reset`, type: 1 },
        { displayText: TEXT.menu,     id: `${p}menu`,              type: 1 },
      ],
      prefix:   p,
    }, { quoted: m });
  },
};
