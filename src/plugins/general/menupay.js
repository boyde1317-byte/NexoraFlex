import crypto from 'node:crypto';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Menu listing all categories and commands, with a payment button.',
  categoryHeader: '┌─────┤⁺₊⊹ {category} ⊹₊⁺├─────┘',
  commandLine: '❖> \'{prefix}{command}',
  fallbackList: '❖> \'{prefix}menupay\n❖> \'{prefix}ping\n❖> \'{prefix}owner',
  body: 'All {botName} Category And Commands',
};

const OWNER_NUMBER = '233554213856';

export default {
  name: 'menupay',
  aliases: [],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, client, prefix }) => {
    const p = prefix || '.';
    const plugins = client?.commands ? [...client.commands.values()] : [];
    const tags = {};
    let total = 0;

    for (const p of plugins) {
      const cat = p.category || 'general';
      if (!tags[cat]) tags[cat] = [];
      tags[cat].push(p.name);
    }

    let footer = '';
    for (const cat in tags) {
      footer += fill(TEXT.categoryHeader, { category: cat.toUpperCase() }) + '\n';
      for (const cmd of tags[cat]) {
        footer += fill(TEXT.commandLine, { prefix: p, command: cmd }) + '\n';
        total++;
      }
      footer += '\n';
    }
    if (!footer) footer = fill(TEXT.fallbackList, { prefix: p });

    await sock.relayMessage(
      m.from,
      {
        messageContextInfo: {
          messageSecret: crypto.randomBytes(32),
        },
        interactiveMessage: {
          body: {
            text: fill(TEXT.body, { botName: brand.name }),
          },
          footer: {
            text: footer.trim(),
          },
          nativeFlowMessage: {
            buttons: [
              {
                name: 'review_and_pay',
                buttonParamsJson: JSON.stringify({
                  currency: 'USD',
                  payment_type: 'upr',
                  total_amount: { value: 0, offset: 100 },
                  reference_id: 'NEXORA-MENU',
                  type: 'physical-goods',
                  order: { status: 'pending', order_type: 'PAYMENT_REQUEST' },
                  payment_settings: [
                    {
                      type: 'payment_account',
                      payment_account: {
                        account_type: 'digital_wallet',
                        identifier_type: 'phone_number',
                        identifier_value: `+${OWNER_NUMBER}`,
                        institution_name: `${brand.name} - Total: ${total} Commands`,
                        beneficiary_name: brand.name,
                      },
                    },
                  ],
                }),
              },
            ],
            messageVersion: 1,
          },
          contextInfo: {
            stanzaId: crypto.randomBytes(16).toString('hex').toUpperCase(),
            participant: `${OWNER_NUMBER}@s.whatsapp.net`,
            expiration: 7776000,
            disappearingMode: { initiator: 0 },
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
                content: [{ tag: 'native_flow', attrs: { name: 'order_details' } }],
              },
            ],
          },
        ],
      }
    );
  },
};
