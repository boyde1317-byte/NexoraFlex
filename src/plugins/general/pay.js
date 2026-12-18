// The biz additionalNodes block marks the message as a payment request on the wire; keep it.
import crypto from 'crypto';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Send a payment request invoice.',
  defaultProduct: '{botName} Premium',
  note: 'Thank you for shopping at the {botName} Store',
  invoice: '🧾 *INVOICE - {botName}*\n\n📦 Product: {product}\n💰 Price: ${amount}\n\nTap below for payment details',
  footer: '{botName} Official Store',
  fallback: '🧾 *INVOICE - {botName}*\n\n📦 Product: {product}\n💰 Price: ${amount}\n\nThe interactive payment card could not be delivered — please contact the owner to pay.',
};

export default {
  name: 'pay',
  aliases: ['payment'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args }) => {
    const text = args.join(' ');
    const [harga, nama] = text.split('|');

    const amount = parseInt(harga, 10) || 13;
    const productName = nama?.trim() || fill(TEXT.defaultProduct, { botName: brand.name });
    const note = fill(TEXT.note, { botName: brand.name });
    const total = amount * 100; // offset 100

    const paymentParams = {
      currency: 'USD',
      total_amount: { value: total, offset: 100 },
      reference_id: `nexora_${Date.now()}`,
      type: 'physical-goods',
      order: {
        status: 'payment_requested',
        subtotal: { value: 0, offset: 100 },
        order_type: 'PAYMENT_REQUEST',
        items: [
          {
            retailer_id: 'nexora_store',
            name: productName,
            amount: { value: total, offset: 100 },
            quantity: 1,
          },
        ],
      },
      additional_note: note,
      native_payment_methods: [],
      share_payment_status: true,
    };

    try {
      await sock.relayMessage(m.from, {
        messageContextInfo: {
          messageSecret: crypto.randomBytes(32),
        },
        interactiveMessage: {
          body: { text: fill(TEXT.invoice, { botName: brand.name, product: productName, amount }) },
          footer: { text: fill(TEXT.footer, { botName: brand.name }) },
          nativeFlowMessage: {
            buttons: [
              {
                name: 'review_and_pay',
                buttonParamsJson: JSON.stringify(paymentParams),
              },
            ],
          },
          contextInfo: {
            expiration: 7776000,
            ephemeralSettingTimestamp: 1,
            disappearingMode: { initiator: 0 },
          },
        },
      }, {
        additionalNodes: [
          {
            tag: 'biz',
            attrs: {},
            content: [
              {
                tag: 'interactive',
                attrs: { type: 'native_flow', v: '1' },
                content: [{ tag: 'native_flow', attrs: { name: 'order_details' } }],
              },
            ],
          },
        ],
      });
    } catch (err) {
      console.warn('[pay] payment relay failed, plain fallback:', err.message);
      await m.reply(fill(TEXT.fallback, { botName: brand.name, product: productName, amount }));
    }
  },
};
