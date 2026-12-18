import crypto from 'crypto';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Buy the {botName} script — {price} GHS.',
  defaultItem: '{botName} - SC',
  subtitle: '{botName} Store',
  body: '*{item}*\n\n💰 Amount: {price} GHS\n\nDev: {beneficiary} - {botName}\nSecure payment 💳',
  footer: '{botName} - whatsapp-bot',
  error: '❌ Error: {error}',
};

const PRICE_GHS = 200;

// Live receiving accounts; payment fields, not display text.
const BENEFICIARY = 'Samuel Nkansah Antwi';

const EUR_IBAN = process.env.NEXORA_EUR_IBAN || 'GB37CLJU04130744591886';
const EUR_INSTITUTION = 'Clear Junction Limited';

const US_BANK_ACCOUNT = process.env.NEXORA_US_BANK_ACCOUNT || '214464022748';
const US_INSTITUTION = 'Lead Bank';

const MM_PHONE = process.env.NEXORA_MOBILE_MONEY || '233554213856';
const MM_INSTITUTION = 'Mobile Money';

export default {
  name: 'sc',
  aliases: ['script'],
  category: 'general',
  description: fill(TEXT.description, { botName: brand.name, price: PRICE_GHS }),
  cooldown: 3000,
  execute: async ({ m, sock, args }) => {
    try {
      const itemName = args.join(' ') || fill(TEXT.defaultItem, { botName: brand.name });
      const priceGHS = PRICE_GHS;
      const priceValue = priceGHS * 100;
      const refId = `PAY-${Date.now()}`;

      const paymentJson = {
        currency: 'GHS',
        payment_configuration: '',
        payment_type: 'upr',
        total_amount: { value: priceValue, offset: 100 },
        reference_id: refId,
        type: 'physical-goods',
        order: {
          status: 'pending',
          description: itemName,
          subtotal: { value: priceValue, offset: 100 },
          tax: { value: 0, offset: 100 },
          discount: { value: 0, offset: 100 },
          shipping: { value: 0, offset: 100 },
          order_type: 'PAYMENT_REQUEST',
          items: [{ name: itemName.slice(0, 30), amount: { value: priceValue, offset: 100 }, quantity: 1 }],
        },
        payment_settings: [
          {
            type: 'payment_account',
            payment_account: {
              account_type: 'bank_account',
              identifier_type: 'iban',
              identifier_value: EUR_IBAN,
              institution_name: EUR_INSTITUTION,
              beneficiary_name: BENEFICIARY,
            },
          },
          {
            type: 'payment_account',
            payment_account: {
              account_type: 'bank_account',
              identifier_type: 'id_account_number',
              identifier_value: US_BANK_ACCOUNT,
              institution_name: US_INSTITUTION,
              beneficiary_name: BENEFICIARY,
            },
          },
          {
            type: 'payment_account',
            payment_account: {
              account_type: 'digital_wallet',
              identifier_type: 'phone_number',
              identifier_value: MM_PHONE,
              institution_name: MM_INSTITUTION,
              beneficiary_name: BENEFICIARY,
            },
          },
        ],
        additional_note: itemName,
        native_payment_methods: [],
        share_payment_status: false,
        is_soft_deleted: false,
      };

      await sock.relayMessage(
        m.from,
        {
          messageContextInfo: {
            messageSecret: crypto.randomBytes(32),
          },
          interactiveMessage: {
            header: {
              title: itemName.slice(0, 30),
              subtitle: fill(TEXT.subtitle, { botName: brand.name }),
              hasMediaAttachment: false,
            },
            body: {
              text: fill(TEXT.body, { item: itemName, price: priceGHS, beneficiary: BENEFICIARY, botName: brand.name }),
            },
            footer: { text: fill(TEXT.footer, { botName: brand.name }) },
            nativeFlowMessage: {
              buttons: [
                {
                  name: 'review_and_pay',
                  buttonParamsJson: JSON.stringify(paymentJson),
                },
              ],
              messageVersion: 1,
            },
            contextInfo: {
              forwardingScore: 1,
              isForwarded: false,
            },
          },
        },
        {
          additionalNodes: [
            {
              tag: 'biz',
              attrs: {},
              content: [
                {
                  tag: 'interactive',
                  attrs: { type: 'native_flow', v: '1' },
                  content: [
                    { tag: 'native_flow', attrs: { name: 'order_details' } },
                  ],
                },
              ],
            },
          ],
        }
      );
    } catch (e) {
      console.error('[sc]', e);
      await sock.sendMessage(m.from, { text: fill(TEXT.error, { error: e.message }) }, { quoted: m });
    }
  },
};
