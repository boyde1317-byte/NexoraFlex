import { Providers } from '../../lib/webClient.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Convert currency.',
  usage: 'Usage: `{prefix}currency <amount> <from> <to>`\nExample: `{prefix}currency 100 USD EUR`',
  currencyConverterTitle: 'CURRENCY CONVERTER',
  invalidAmountProvided: 'Invalid amount provided.',
  currencyConversionAmountRate: '💱 *CURRENCY CONVERSION*\n\n*Amount:* {amount} {base}\n*Rate:* 1 {base} = {rate} {target}\n*Result:* *{result} {target}*\n\n_Last Updated: {date}_',
  exchangeRateFooter: 'NEXORA • ExchangeRate',
  copyResult: '📋 Copy Result',
  failed: 'Failed to convert currency: {error}',
};

export default {
  name: 'currency',
  category: 'web',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    if (args.length < 3) {
      return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.currencyConverterTitle);
    }
    
    const amount = parseFloat(args[0]);
    const base = args[1].toUpperCase();
    const target = args[2].toUpperCase();
    
    if (isNaN(amount)) return await m.reply.error(TEXT.invalidAmountProvided);
    
    try {
      const data = await Providers.currency(base, target);
      const rate = data.rate;
      const result = amount * rate;
      
      const text = fill(TEXT.currencyConversionAmountRate, { amount: amount, base: base, rate: rate, target: target, result: result.toFixed(2), date: data.date });

      await copyResultCard(sock, m.from, {
        text,
        footer: TEXT.exchangeRateFooter,
        copyLabel: TEXT.copyResult,
        copyValue: result.toFixed(2)
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
