import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { imageManager } from '../../images/imageManager.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Native WhatsApp commerce cards: product, order, catalog, invoice, payment request, poll result.',
  originReplied: 'replied image',
  originDefault: 'default',
  usage: 'Usage:\n`{prefix}product Title | 50 GHS | Description`\n`{prefix}ordercard Title | 50 GHS | Note`\n`{prefix}pollresult Question | Option A:12 | Option B:8`\n\n_Tip: reply to an image to use it as the product/thumbnail image._',
  productUsage: 'Invalid format. Usage: `{prefix}product Title | 50 GHS | Description | sale:40 | btn:Buy Now >> https://link`',
  noImage: 'No image available — reply to an image or set the default menu image.',
  noThumbnail: 'No thumbnail available — reply to an image or set the default menu image.',
  noAttachment: 'No attachment available — reply to an image or set the default menu image.',
  priceLabel: '{amount} {currency}',
  retailerFooter: '{retailer} • {price}',
  fusionSent: '🛍️ Fusion card sent (product-in-header, r12) — *{title}* @ {price} • {buttons} button{plural}. Did the product card paint?',
  saleSubtitle: '{amount} {currency} → {sale} {currency}',
  interactiveSent: '🛍️ Interactive product card sent — *{title}* @ {price} • {buttons} button{plural} (image: {origin})',
  productSent: '🛍️ Product card sent — *{title}* @ {amount} {currency}{sale}{count} (image: {origin})',
  saleSuffix: ' (sale: {sale})',
  imagesSuffix: ' • {count} images',
  catalogUsage: 'Invalid format. Usage: `{prefix}catalog {botName} Store | Premium hosting & tools` — reply to an image for the catalog cover.',
  catalogSent: '🏬 Catalog card sent — *{title}* (cover: {origin})',
  ordercardUsage: 'Invalid format. Usage: `{prefix}ordercard Order Title | 50 GHS | Note`',
  orderSent: '🧾 Order card sent — *{title}* · total {amount} {currency} (thumbnail: {origin})',
  pollUsage: 'Need a question and 2+ options. Usage: `{prefix}pollresult Best OS? | Ubuntu:34 | Debian:12`',
  pollSent: '📊 Poll result snapshot sent — *{name}* ({total} total votes)',
  invoiceWord: 'Invoice',
  invoiceSent: '🧾 Invoice card sent — _{note}_ (attachment: {origin})',
  payreqUsage: 'Invalid format. Usage: `{prefix}requestpayment 50 GHS | Note` — reply to the person you\'re billing.',
  payreqNote: 'Payment request: {amount} {currency}',
  payreqSent: '💳 Payment request sent — *{amount} {currency}* → {target} (expires in 24h)',
  unknownSub: 'Unknown subcommand. Try `{prefix}product`, `{prefix}ordercard` or `{prefix}pollresult`.',
  action: 'Commerce card',
};

const DEFAULT_CURRENCY = 'GHS';

function parsePrice(token) {
  const m = String(token || '').trim().match(/^([\d.,]+)\s*[,\s]\s*([A-Za-z]{3})$|^([\d.,]+)$|^([\d.,]+)\s+([A-Za-z]{3})$/);
  if (!m) return null;
  if (m[1]) return { amount: Number(m[1].replace(/,/g, '')), currency: m[2].toUpperCase() };
  if (m[3]) return { amount: Number(m[3].replace(/,/g, '')), currency: DEFAULT_CURRENCY };
  return { amount: Number(m[4].replace(/,/g, '')), currency: m[5].toUpperCase() };
}

function ownJid(sock) {
  const id = sock.user?.id || '';
  return id.split(':')[0].replace(/@s\.whatsapp\.net$/, '') + '@s.whatsapp.net';
}

async function resolveImage(m) {
  const quoted = m.quoted;
  if (quoted && (quoted.imageMessage || quoted.message?.imageMessage)) {
    try {
      return { buffer: await quoted.download(), origin: TEXT.originReplied };
    } catch {}
  }
  try {
    const img = await imageManager.getMenuImage(5);
    if (img?.buffer) return { buffer: img.buffer, origin: TEXT.originDefault };
    if (img?.source?.startsWith?.('http')) {
      const res = await fetch(img.source);
      if (res.ok) return { buffer: Buffer.from(await res.arrayBuffer()), origin: TEXT.originDefault };
    }
  } catch { /* fall through */ }
  return null;
}

export default {
  name: 'product',
  aliases: ['productcard', 'ordercard', 'pollresult', 'invoice', 'requestpayment', 'payreq', 'catalog'],
  category: 'general',
  description: TEXT.description,
  cooldown: 10000,
  execute: async ({ sock, m, prefix, args, commandName }) => {
    const p = prefix || '.';
    const text = args.join(' ').trim();
    const command = commandName;
    try {
      const arg = (text || '').trim();
      const parts = arg.split('|').map(s => s.trim()).filter(Boolean);
      if (!parts.length) {
        return await m.reply.error(fill(TEXT.usage, { prefix: p }));
      }

      if (command === 'product' || command === 'productcard') {
        // Parts: Title | Price | [Description] [| flag:value...]
        // Flags (any position after the price, key:value form):
        //   sale:<price>   — salePriceAmount1000 (client strikes through the
        //                    original price and highlights the sale price)
        //   count:<n>      — productImageCount (gallery "n photos" indicator)
        //   retailer:<id>  — retailerId (shop handle shown on the card)
        //   url:<link>     — "Visit" link on the card
        const [title, priceTok, ...rest] = parts;
        const price = parsePrice(priceTok);
        if (!title || !price) {
          return await m.reply.error(fill(TEXT.productUsage, { prefix: p }));
        }

        const flags = {};
        const btns = [];
        const descParts = [];
        for (const tok of rest) {
          // Button flags (make the card interactive — renders as a native-flow
          // interactive message with the product card as the header):
          //   btn:Text >> https://...   → cta_url ("Buy Now" style link)
          //   btncopy:Text >> CODE       → cta_copy (copies CODE to clipboard)
          //   btnid:Text >> any-id      → quick_reply (sends the id back —
          //                                hookable for economy/purchase flows)
          const bm = tok.match(/^(btn|btncopy|btnid):(.+?)\s*>>\s*(.+)$/i);
          if (bm) {
            const kind = bm[1].toLowerCase();
            btns.push(kind === 'btn' ? { text: bm[2].trim(), url: bm[3].trim() }
                    : kind === 'btncopy' ? { text: bm[2].trim(), copy: bm[3].trim() }
                    : { text: bm[2].trim(), id: bm[3].trim() });
            continue;
          }
          const fm = tok.match(/^(sale|count|retailer|url|hdr):(.+)$/i);
          if (fm) flags[fm[1].toLowerCase()] = fm[2].trim();
          else descParts.push(tok);
        }
        const desc = descParts.join(' ') || title;
        const sale = flags.sale ? parsePrice(flags.sale) : null;
        const count = Math.max(1, Math.min(30, parseInt(flags.count, 10) || 1));

        const img = await resolveImage(m);
        if (!img) return await m.reply.error(TEXT.noImage);

        const snapshot = {
          productId: 'SB7-' + Math.random().toString(16).slice(2, 8).toUpperCase(),
          title: title.slice(0, 160),
          description: desc.slice(0, 400),
          priceAmount1000: Math.round(price.amount * 1000),
          currencyCode: price.currency,
          ...(sale ? { salePriceAmount1000: Math.round(sale.amount * 1000) } : {}),
          productImageCount: count,
          firstImageId: 'IMG-' + Math.random().toString(16).slice(2, 10).toUpperCase(),
          ...(flags.retailer ? { retailerId: flags.retailer.slice(0, 64) } : {}),
          ...(flags.url ? { url: flags.url.slice(0, 256) } : {})
        };
        const priceLabel = fill(TEXT.priceLabel, { amount: sale ? sale.amount : price.amount, currency: price.currency });

        if (btns.length && flags.hdr === 'card') {
          await sock.sendMessage(m.from, {
            nativeFlow: btns,
            productHeader: {
              businessOwnerJid: ownJid(sock),
              product: snapshot,
              body: `${title}`,
              footer: priceLabel,
              image: img.buffer
            },
            text: desc.slice(0, 512) || `${title}`,
            footer: flags.retailer ? fill(TEXT.retailerFooter, { retailer: flags.retailer, price: priceLabel }) : priceLabel
          }, { quoted: m });

          return await m.reply.success(
            fill(TEXT.fusionSent, { title, price: priceLabel, buttons: btns.length, plural: btns.length > 1 ? 's' : '' })
          );
        }

        if (btns.length) {
          await sock.sendMessage(m.from, {
            nativeFlow: btns,
            title: title.slice(0, 60),
            subtitle: sale ? fill(TEXT.saleSubtitle, { amount: price.amount, currency: price.currency, sale: sale.amount }) : fill(TEXT.priceLabel, { amount: price.amount, currency: price.currency }),
            image: img.buffer,
            text: desc.slice(0, 512) || `${title}`,
            footer: flags.retailer ? fill(TEXT.retailerFooter, { retailer: flags.retailer, price: priceLabel }) : priceLabel
          }, { quoted: m });

          return await m.reply.success(
            fill(TEXT.interactiveSent, { title, price: priceLabel, buttons: btns.length, plural: btns.length > 1 ? 's' : '', origin: img.origin })
          );
        }

        await sock.sendMessage(m.from, {
          product: snapshot,
          businessOwnerJid: ownJid(sock),
          body: `${title}`,
          footer: priceLabel,
          image: img.buffer,
        }, { quoted: m });

        return await m.reply.success(
          fill(TEXT.productSent, { title, amount: price.amount, currency: price.currency, sale: sale ? fill(TEXT.saleSuffix, { sale: sale.amount }) : '', count: count > 1 ? fill(TEXT.imagesSuffix, { count }) : '', origin: img.origin })
        );
      }

      if (command === 'catalog') {
        const [title, ...descParts] = parts;
        if (!title) {
          return await m.reply.error(fill(TEXT.catalogUsage, { prefix: p, botName: brand.name.split(' ')[0] }));
        }
        const img = await resolveImage(m);
        if (!img) return await m.reply.error(TEXT.noImage);

        await sock.sendMessage(m.from, {
          businessOwnerJid: ownJid(sock),
          catalog: {
            title: title.slice(0, 140),
            description: (descParts.join(' ') || title).slice(0, 300)
          },
          body: title.slice(0, 140),
          footer: brand.copyright || brand.name.split(' ')[0],
          image: img.buffer
        }, { quoted: m });

        return await m.reply.success(fill(TEXT.catalogSent, { title, origin: img.origin }));
      }

      if (command === 'ordercard') {
        const [title, priceTok, note] = parts;
        const price = parsePrice(priceTok);
        if (!title || !price) {
          return await m.reply.error(fill(TEXT.ordercardUsage, { prefix: p }));
        }
        const img = await resolveImage(m);
        if (!img) return await m.reply.error(TEXT.noThumbnail);

        await sock.sendMessage(m.from, {
          orderText: note || title,
          orderTitle: title.slice(0, 120),
          totalAmount1000: Math.round(price.amount * 1000),
          totalCurrencyCode: price.currency,
          thumbnail: img.buffer,
        }, { quoted: m });

        return await m.reply.success(
          fill(TEXT.orderSent, { title, amount: price.amount, currency: price.currency, origin: img.origin })
        );
      }

      if (command === 'pollresult') {
        const [name, ...voteParts] = parts;
        if (!name || voteParts.length < 2) {
          return await m.reply.error(fill(TEXT.pollUsage, { prefix: p }));
        }
        const pollVotes = voteParts.map(vp => {
          const [opt, votes] = vp.split(':').map(s => s.trim());
          return { optionName: opt, optionVoteCount: Number(votes) || 0 };
        });
        const totalVotes = pollVotes.reduce((a, v) => a + v.optionVoteCount, 0);

        await sock.sendMessage(m.from, {
          pollResultSnapshotMessage: {
            name,
            pollType: 0,
            pollVotes
          }
        }, { quoted: m });

        return await m.reply.success(fill(TEXT.pollSent, { name, total: totalVotes }));
      }

      if (command === 'invoice') {
        const note = (parts.join(' ') || TEXT.invoiceWord).slice(0, 300);
        const img = await resolveImage(m);
        if (!img) return await m.reply.error(TEXT.noAttachment);

        await sock.sendMessage(m.from, {
          image: img.buffer,
          invoiceNote: note
        }, { quoted: m });

        return await m.reply.success(fill(TEXT.invoiceSent, { note: note.slice(0, 60), origin: img.origin }));
      }

      if (command === 'requestpayment' || command === 'payreq') {
        const [priceTok, ...noteParts] = parts;
        const price = parsePrice(priceTok);
        if (!price) {
          return await m.reply.error(fill(TEXT.payreqUsage, { prefix: p }));
        }
        const note = noteParts.join(' ') || fill(TEXT.payreqNote, { amount: price.amount, currency: price.currency });

        const target = (m.quoted?.sender) || (m.mentionedJid?.[0]) || m.sender;

        // Fork builder keys off `requestPaymentFrom`; amount fields spread over
        // the IDR defaults. `text` rides along as the noteMessage (extendedText).
        await sock.sendMessage(m.from, {
          requestPaymentFrom: target,
          amount1000: Math.round(price.amount * 1000),
          currencyCodeIso4217: price.currency,
          amount: { currencyCode: price.currency, offset: 1000, value: Math.round(price.amount * 1000) },
          expiryTimestamp: Date.now() + 24 * 60 * 60 * 1000,
          text: note
        }, { quoted: m });

        const payId = await resolveDisplayIdentity(sock, target, m.isGroup ? m.from : null);
        return await m.reply.success(fill(TEXT.payreqSent, { amount: price.amount, currency: price.currency, target: payId.number ? '+' + payId.number : payId.label }));
      }

            return await m.reply.error(fill(TEXT.unknownSub, { prefix: p }));
    } catch (err) {
      console.error('[commerce] Error:', err);
      return await m.reply.error(fill(strings.common.failedAction, { action: TEXT.action, error: err.message }));
    }
  },
};
