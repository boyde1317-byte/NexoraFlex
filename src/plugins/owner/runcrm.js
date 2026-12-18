import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import { downloadMediaMessage } from 'baileys';

// Edit text here
const TEXT = {
  description: "Run a saved CRM relay file (owner only). Reply to the relay.js file, then send .runcrm",
};

const require = createRequire(import.meta.url);

export default {
  name: 'runcrm',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';

    if (!m.quoted) {
      return m.reply(
        `⚠️ *How to use:*\n\n` +
        `Reply to the *relay.js* file that was created, then send *${p}runcrm*\n\n` +
        `📌 Example: Reply to the relay.js file then type ${p}runcrm`
      );
    }

    const quoted = m.quoted;
    const fileName = quoted?.message?.documentMessage?.fileName
      || quoted?.msg?.documentMessage?.fileName
      || '';
    const mimetype = quoted?.message?.documentMessage?.mimetype
      || quoted?.mimetype
      || '';
    const isDocument = mimetype === 'application/javascript'
      || fileName === 'relay.js'
      || fileName.endsWith('.js')
      || !!quoted?.message?.documentMessage
      || !!quoted?.msg?.documentMessage;

    if (!isDocument) {
      return m.reply(
        `❌ Not a valid file!\n\n` +
        `📌 Reply to the *relay.js* file sent by the bot`
      );
    }

    const tempFile = path.join(
      os.tmpdir(),
      `nexora-crm-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.js`
    );

    try {
      const downloadTarget = quoted?.fakeObj || quoted;
      const media = await downloadMediaMessage(downloadTarget, 'buffer', {});
      if (!media?.length) {
        return m.reply('❌ Failed to download the file');
      }

      const fileContent = media.toString('utf8');
      let crmData;
      try {
        fs.writeFileSync(tempFile, fileContent);
        crmData = require(tempFile);
      } catch (e) {
        return m.reply(`❌ Failed to parse CRM:\n${e.message}`);
      } finally {
        try { fs.unlinkSync(tempFile); } catch (_) {}
      }

      if (!crmData || !crmData.payload) {
        return m.reply('❌ Invalid CRM or empty payload');
      }

      const payload = crmData.payload;

      if (payload.hasButtons && payload.buttonData) {
        const buttonMsg = {
          text: payload.buttonData.contentText || payload.text || '',
          footer: payload.buttonData.footerText || '',
          buttons: payload.buttonData.buttons || [],
          headerType: payload.buttonData.headerType || 6,
        };
        if (payload.locationData) {
          buttonMsg.location = payload.locationData;
        }
        await sock.sendMessage(m.from, buttonMsg, { quoted: m });
      } else if (payload.rawMessage && Object.keys(payload.rawMessage).length > 0) {
        await sock.sendMessage(m.from, payload.rawMessage, { quoted: m });
      } else if (payload.text) {
        await sock.sendMessage(m.from, { text: payload.text }, { quoted: m });
      } else {
        return m.reply('❌ No content to send from the CRM');
      }

      await sock.sendMessage(m.from, {
        react: { text: '✅', key: m.key },
      });

      let infoText = `✅ *CRM ran successfully*\n\n`;
      infoText += `📅 Created: ${crmData.createdAt || 'Unknown'}\n`;
      infoText += `👤 Creator: ${crmData.creator || 'Unknown'}\n`;
      infoText += `📝 Type: ${payload.type || 'Unknown'}\n`;
      infoText += `🔘 Button: ${payload.hasButtons ? '✅ Yes' : '❌ No'}\n`;
      if (payload.hasLocation) {
        infoText += `📍 Location: ✅ Yes\n`;
      }

      await sock.sendMessage(m.from, { text: infoText }, { quoted: m });
    } catch (e) {
      console.error('RUNCRM ERROR:', e);
      return m.reply(
        '❌ Failed to run the CRM.\n\n' +
        (e?.message || String(e))
      );
    } finally {
      try { if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile); } catch (_) {}
    }
  },
};
