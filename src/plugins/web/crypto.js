import { Providers } from '../../lib/webClient.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Get cryptocurrency prices.',
  usage: 'Usage: `{prefix}crypto <coin>`\n\nExamples:\n• `{prefix}crypto bitcoin`\n• `{prefix}crypto eth`\n• `{prefix}crypto sol`\n\nCommon: btc, eth, sol, ada, doge, xrp, dot, link, ltc, bnb',
  cryptoPriceTitle: 'CRYPTO PRICE',
  usd: 'USD',
  eur: 'EUR',
  gbp: 'GBP',
  hChange: '24h Change',
  priceTitle: '₿ {coinId} PRICE',
  currency: 'Currency',
  price: 'Price',
  coinGeckoFooter: 'NEXORA • CoinGecko',
  priceUsdEurGbp: '₿ *{coinId} PRICE*\n\n*USD:* ${usd}\n*EUR:* €{eur}\n*GBP:* £{gbp}\n*24h:* {arrow} {changeStr}',
};

// Common coin aliases → CoinGecko IDs
const COIN_ALIASES = {
  btc:    'bitcoin',
  eth:    'ethereum',
  sol:    'solana',
  ada:    'cardano',
  doge:   'dogecoin',
  xrp:    'ripple',
  dot:    'polkadot',
  matic:  'matic-network',
  avax:   'avalanche-2',
  link:   'chainlink',
  ltc:    'litecoin',
  bnb:    'binancecoin',
  uni:    'uniswap',
  atom:   'cosmos',
  trx:    'tron',
  shib:   'shiba-inu',
  pepe:   'pepe',
};

export default {
  name: 'crypto',
  aliases: ['price', 'coinprice'],
  category: 'web',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const input = args[0]?.toLowerCase().trim();
    if (!input) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: prefix }),
        TEXT.cryptoPriceTitle
      );
    }

    const coinId = COIN_ALIASES[input] || input;

    await withReactionStatus(m, async () => {
      const price = await Providers.crypto(coinId);
      const change24h = price.usd_24h_change ?? 0;
      const arrow = change24h >= 0 ? '📈' : '📉';
      const changeStr = change24h >= 0 ? `+${change24h.toFixed(2)}%` : `${change24h.toFixed(2)}%`;

      const rows = [
        [TEXT.usd, `$${price.usd.toLocaleString()}`],
        [TEXT.eur, `€${price.eur.toLocaleString()}`],
        [TEXT.gbp, `£${price.gbp.toLocaleString()}`],
        [TEXT.hChange, `${arrow} ${changeStr}`],
      ];

      try {
        await richTableCard(sock, m.from, {
          title:   fill(TEXT.priceTitle, { coinId: coinId.toUpperCase() }),
          headers: [TEXT.currency, TEXT.price],
          rows,
          footer:  TEXT.coinGeckoFooter,
        }, { quoted: m });
      } catch (err) {
        const text = fill(TEXT.priceUsdEurGbp, { coinId: coinId.toUpperCase(), usd: price.usd.toLocaleString(), eur: price.eur.toLocaleString(), gbp: price.gbp.toLocaleString(), arrow: arrow, changeStr: changeStr });
        await m.reply(text);
      }
    });
  },
};
