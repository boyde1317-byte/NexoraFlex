import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Donate via QRIS.',
  usage: '💳 *QRIS DONATION — {botName}*\n\nUsage: `{prefix}donate <amount>`\nExample: `{prefix}donate 10000`\n\nMinimum {min} • Maximum {max}',
  tooSmall: 'Minimum donation is {min}.',
  tooLarge: 'Maximum donation is {max}.',
  createFailed: 'Could not create the QRIS payment: {error}',
  caption: '💳 *QRIS DONATION — {botName}*\n\n🕓 *Expires:* {expires} WIB\n💸 *Admin fee:* {fee}\n💰 *Total:* {total}\n📦 *Order ID:* #{orderId}\n\nScan the QR above to pay. Thank you for supporting {botName} 🙏',
  fallback: '{caption}\n\nPayment code: {code}',
};

// Never commit a real Pakasir key here; use env/config.

const MIN_AMOUNT = 1000;
const MAX_AMOUNT = 1000000;

const fmtIDR = (n) => `Rp${Number(n || 0).toLocaleString('id-ID')}`;

async function createQris(project, apikey, amount) {
  const orderId = `NEXORA_MD-${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
  const res = await fetch('https://app.pakasir.com/api/transactioncreate/qris', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project, order_id: orderId, amount, api_key: apikey }),
  });
  if (!res.ok) throw new Error(`Pakasir HTTP ${res.status}`);
  const data = await res.json();
  if (!data?.payment) throw new Error('Pakasir did not return a payment.');
  return data.payment;
}

export default {
  name: 'donate',
  aliases: ['donation'],
  category: 'general',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const amount = parseInt(args[0], 10);
    if (!amount || Number.isNaN(amount)) {
      return m.reply(fill(TEXT.usage, { botName: brand.name, prefix: p, min: fmtIDR(MIN_AMOUNT), max: fmtIDR(MAX_AMOUNT) }));
    }
    if (amount < MIN_AMOUNT) return m.reply.warn(fill(TEXT.tooSmall, { min: fmtIDR(MIN_AMOUNT) }));
    if (amount > MAX_AMOUNT) return m.reply.warn(fill(TEXT.tooLarge, { max: fmtIDR(MAX_AMOUNT) }));

    if (!PAKASIR_PROJECT_SLUG || PAKASIR_PROJECT_SLUG.startsWith('PASTE_YOUR_')
      || !PAKASIR_API_KEY || PAKASIR_API_KEY.startsWith('PASTE_YOUR_')) {
      return m.reply.error(strings.common.notConfigured);
    }

    let payment;
    try {
      payment = await createQris(PAKASIR_PROJECT_SLUG, PAKASIR_API_KEY, amount);
    } catch (err) {
      console.warn('[donate] QRIS creation failed:', err.message);
      return m.reply.error(fill(TEXT.createFailed, { error: err.message }));
    }

    const expiredAt = payment.expired_at ? new Date(payment.expired_at) : null;
    const expiredTime = expiredAt
      ? expiredAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' })
      : '—';

    const caption = fill(TEXT.caption, {
      botName: brand.name, expires: expiredTime, fee: fmtIDR(payment.fee),
      total: fmtIDR(payment.total_payment), orderId: payment.order_id,
    });

    try {
      await sock.sendMessage(m.from, {
        image: { url: `https://quickchart.io/qr?text=${encodeURIComponent(payment.payment_number)}` },
        caption,
      }, { quoted: m });
    } catch (err) {
      console.warn('[donate] QR image send failed, text fallback:', err.message);
      await m.reply(fill(TEXT.fallback, { caption, code: payment.payment_number }));
    }
  },
};
