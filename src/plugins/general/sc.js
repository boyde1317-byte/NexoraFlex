/**
 * sc.js — .sc [item name] — sell the bot script (payment request).
 *
 * Ported from the LUNA MD sc plugin (luna-md/plugins/sc.js).
 *
 * PRICE: 200 GHS (Ghana cedis), fixed. The card charges
 * priceGHS * 100 = 20000 (offset 100), i.e. 200.00 GHS.
 *
 * What changed from the original LUNA MD plugin:
 *   - Brand: LUNA MD -> NEXORA MD.
 *   - Currency: MAD (Moroccan dirham) -> GHS (Ghana cedis).
 *   - Dev phone 212674375708 (old owner, Morocco) -> the Ghana
 *     mobile-money number below.
 *   - messageSecret was a hand-rolled random byte array; it is now a
 *     fresh crypto.randomBytes(32) per send.
 *   - The MoPay digital-wallet entry (a Moroccan wallet) is now the
 *     Ghana 'Mobile Money' entry.
 *   - The two placeholder accounts (myPayPal = 'your-paypal@email.com',
 *     myBank = '0') and the Wafacash entry are gone. The card now
 *     carries the three real receiving accounts below.
 *
 * PAYMENT ACCOUNTS (all three pay the same beneficiary):
 *   1. EUR  — IBAN at Clear Junction Limited
 *   2. USD  — bank account number at Lead Bank
 *   3. GHS  — Mobile Money on the dev phone number
 *
 * The two account identifiers can be overridden by the Fly app's
 * secrets of the same name (NEXORA_EUR_IBAN / NEXORA_US_BANK_ACCOUNT),
 * so the deployed app and this file stay in step. The literals below
 * are the live values; the env vars only replace them when set.
 */
import crypto from 'crypto';

// ── Live receiving accounts — all under the same beneficiary ──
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
  description: 'Buy the NEXORA MD script — 200 GHS. Usage: .sc [item name]',
  cooldown: 3000,
  execute: async ({ m, sock, args }) => {
    try {
      const itemName = args.join(' ') || 'NEXORA MD - SC';
      const priceGHS = 200; // fixed price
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
              subtitle: 'NEXORA MD Store',
              hasMediaAttachment: false,
            },
            body: {
              text: `*${itemName}*\n\n💰 Amount: ${priceGHS} GHS\n\nDev: ${BENEFICIARY} - NEXORA MD\nSecure payment 💳`,
            },
            footer: { text: 'NEXORA MD - whatsapp-bot' },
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
      await sock.sendMessage(m.from, { text: `❌ Error: ${e.message}` }, { quoted: m });
    }
  },
};
