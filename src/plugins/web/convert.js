import { withReactionStatus } from '../../lib/cosmetics.js';
import { richTableCard, copyResultCard } from '../../lib/interactiveKit.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Convert units and currencies.',
  failed: 'Failed to fetch exchange rates.',
  usage: 'Usage: `{prefix}convert <amount> <from> to <to>`\n\nExamples:\n• `{prefix}convert 100 usd to ghs` — Currency\n• `{prefix}convert 1 km to mi` — Length\n• `{prefix}convert 1 kg to lb` — Weight\n• `{prefix}convert 100 C to F` — Temperature\n• `{prefix}convert 1 gb to mb` — Data',
  converterTitle: 'CONVERTER',
  temperatureConversion: '🌡️ *TEMPERATURE CONVERSION*\n\n{value}{fromLabel} = *{resultStr}{toLabel}*',
  converterFooter: 'NEXORA • Converter',
  conversion: '📐 *{fromCat} CONVERSION*\n\n{value} {from} = *{resultStr} {to}*',
  unknownUnitOrCurrency: 'Unknown unit or currency: *{fromUpper}* or *{toUpper}*.\n\nSupported currencies: USD, EUR, GBP, GHS, NGN, KES, ZAR, INR, JPY, CNY, and more.\n\nType `{prefix}currency` to see full currency list.',
  currencyConversionTitle: '💱 CURRENCY CONVERSION',
  field: 'Field',
  value: 'Value',
  amount: 'Amount',
  converted: 'Converted',
  rate: 'Rate',
  currencyFooter: 'NEXORA • Currency',
  currencyResult: '💱 *{value} {fromUpper} = {resultStr} {toUpper}*\n\nRate: 1 {fromUpper} = {rate} {toUpper}',
};

const CURRENCY_CACHE = { rates: null, timestamp: 0 };
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

const UNITS = {
  // Length (base: meter)
  length: {
    mm: 0.001, cm: 0.01, m: 1, km: 1000,
    in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344,
  },
  // Weight (base: gram)
  weight: {
    mg: 0.001, g: 1, kg: 1000, t: 1_000_000,
    oz: 28.3495, lb: 453.592,
  },
  // Data (base: byte)
  data: {
    b: 1, kb: 1024, mb: 1024**2, gb: 1024**3, tb: 1024**4,
  },
  // Time (base: second)
  time: {
    s: 1, m: 60, h: 3600, d: 86400, w: 604800,
  },
  // Volume (base: liter)
  volume: {
    ml: 0.001, l: 1,
    gal: 3.78541, qt: 0.946353, pt: 0.473176, cup: 0.236588,
    floz: 0.0295735,
  },
};

function findUnitCategory(unit) {
  const lower = unit.toLowerCase();
  for (const [cat, units] of Object.entries(UNITS)) {
    if (units[lower] !== undefined) return cat;
  }
  return null;
}

function convertTemperature(value, from, to) {
  let celsius;
  if (from === 'c') celsius = value;
  else if (from === 'f') celsius = (value - 32) * 5/9;
  else if (from === 'k') celsius = value - 273.15;
  else return null;

  if (to === 'c') return celsius;
  if (to === 'f') return celsius * 9/5 + 32;
  if (to === 'k') return celsius + 273.15;
  return null;
}

async function getExchangeRates() {
  const now = Date.now();
  if (CURRENCY_CACHE.rates && now - CURRENCY_CACHE.timestamp < CACHE_TTL) {
    return CURRENCY_CACHE.rates;
  }

  const res = await fetch('https://allratestoday.com/api/compat/exchangerate-host/latest?base=USD', {
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json();
  if (!data.rates) throw new Error(TEXT.failed);

  // The base currency is not part of the response.
  CURRENCY_CACHE.rates = { USD: 1, ...data.rates };
  CURRENCY_CACHE.timestamp = now;
  return CURRENCY_CACHE.rates;
}

export default {
  name: 'convert',
  aliases: ['conv', 'unit', 'convertor'],
  category: 'web',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';

    // Parse: <amount> <from> to <to>  OR  <amount><from> to <to>
    const input = args.join(' ');

    // Currency: "100 usd to ghs"
    const match = input.match(/^([\d.]+)\s+(\w+)\s+to\s+(\w+)$/i);
    if (!match) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.converterTitle
      );
    }

    const value = parseFloat(match[1]);
    const from = match[2].toLowerCase();
    const to   = match[3].toLowerCase();

    // Try temperature first (C/F/K are single letters)
    if (['c', 'f', 'k'].includes(from) && ['c', 'f', 'k'].includes(to)) {
      const result = convertTemperature(value, from, to);
      if (result !== null) {
        const resultStr = result.toFixed(2);
        const fromLabel = from === 'c' ? '°C' : from === 'f' ? '°F' : 'K';
        const toLabel   = to === 'c' ? '°C' : to === 'f' ? '°F' : 'K';

        try {
          return await copyResultCard(sock, m.from, {
            text: fill(TEXT.temperatureConversion, { value: value, fromLabel: fromLabel, resultStr: resultStr, toLabel: toLabel }),
            footer: TEXT.converterFooter,
            copyValue: `${value}${fromLabel} = ${resultStr}${toLabel}`,
          }, { quoted: m });
        } catch (_) {
          return await m.reply(`🌡️ *${value}${fromLabel} = ${resultStr}${toLabel}*`);
        }
      }
    }

    // Try unit conversion
    const fromCat = findUnitCategory(from);
    const toCat = findUnitCategory(to);

    if (fromCat && toCat && fromCat === toCat) {
      const fromFactor = UNITS[fromCat][from];
      const toFactor = UNITS[fromCat][to];
      const result = (value * fromFactor) / toFactor;

      const resultStr = result < 0.01 ? result.toExponential(4) : result.toFixed(4).replace(/\.?0+$/, '');

      try {
        return await copyResultCard(sock, m.from, {
          text: fill(TEXT.conversion, { fromCat: fromCat.toUpperCase(), value: value, from: from, resultStr: resultStr, to: to }),
          footer: TEXT.converterFooter,
          copyValue: `${value} ${from} = ${resultStr} ${to}`,
        }, { quoted: m });
      } catch (_) {
        return await m.reply(`📐 *${value} ${from} = ${resultStr} ${to}*`);
      }
    }

    // Try currency conversion
    await withReactionStatus(m, async () => {
      try {
        const rates = await getExchangeRates();
        const fromUpper = from.toUpperCase();
        const toUpper = to.toUpperCase();

        if (!rates[fromUpper] || !rates[toUpper]) {
          return await m.reply.error(
            fill(TEXT.unknownUnitOrCurrency, { fromUpper: fromUpper, toUpper: toUpper, prefix: p })
          );
        }

        // Convert: value in `from` → USD → `to`
        const inUSD = value / rates[fromUpper];
        const result = inUSD * rates[toUpper];
        const resultStr = result.toLocaleString(undefined, { maximumFractionDigits: 2 });

        try {
          return await richTableCard(sock, m.from, {
            title: TEXT.currencyConversionTitle,
            headers: [TEXT.field, TEXT.value],
            rows: [
              [TEXT.amount,     `${value.toLocaleString()} ${fromUpper}`],
              [TEXT.converted,  `${resultStr} ${toUpper}`],
              [TEXT.rate,       `1 ${fromUpper} = ${(rates[toUpper] / rates[fromUpper]).toFixed(4)} ${toUpper}`],
            ],
            footer: TEXT.currencyFooter,
          }, { quoted: m });
        } catch (_) {
          return await m.reply(
            fill(TEXT.currencyResult, { value: value.toLocaleString(), fromUpper: fromUpper, resultStr: resultStr, toUpper: toUpper, rate: (rates[toUpper] / rates[fromUpper]).toFixed(4) })
          );
        }
      } catch (err) {
        return await m.reply.error(fill(strings.common.failedAction, { action: 'Conversion', error: err.message }));
      }
    });
  }
};
