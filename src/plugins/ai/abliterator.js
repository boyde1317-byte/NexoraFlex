import { fill } from '../../../config/strings.js';
import { buildBrandContactQuote } from '../../lib/brand.js';
import { baileysBridge } from '../../core/baileysBridge.js';

import fs from 'node:fs';
import path from 'node:path';
const HIST_FILE = path.join(process.cwd(), 'data', 'abl-history.json');
const loadHist = () => { try { return new Map(Object.entries(JSON.parse(fs.readFileSync(HIST_FILE, 'utf8')))); } catch { return new Map(); } };
const history = loadHist();
const saveHist = () => { try { fs.mkdirSync(path.dirname(HIST_FILE), { recursive: true }); fs.writeFileSync(HIST_FILE, JSON.stringify(Object.fromEntries(history))); } catch {} };

// Edit text here
const TEXT = {
  description: 'Chat with Abliterator DeepSeek (default) or Kimi. Usage: .abl <question> | .abl kimi <question>',
  ask: 'Ask something.\n\nExample:\n{prefix}abl explain quantum computing simply',
  noKey: 'Abliterator API key not set. Owner: create one at abliterator.ai/keys and set ABLITERATOR_API_KEY.',
  failed: 'Abliterator request failed: {error}',
  noAnswer: 'Abliterator returned no answer',
};

const API_URL = 'https://abliterator.ai/v1/chat/completions';
const MODELS = {
  deepseek: 'deepseek-v4.1-flash-abliterated',
  kimi: 'kimi-k3.1-pro-abliterated',
};

export default {
  name: 'abliterator',
  aliases: ['abl', 'abliterated'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    let model = MODELS.deepseek;
    const words = [...args];
    if (words[0] && MODELS[words[0].toLowerCase()]) {
      model = MODELS[words.shift().toLowerCase()];
    }
    const prompt = String(words.join(' ') || m.quoted?.text || '').trim();
    if (!prompt) return m.reply(fill(TEXT.ask, { prefix: p }));
    const key = String(process.env.ABLITERATOR_API_KEY || '').trim();
    if (!key) return m.reply.error(TEXT.noKey);
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, messages: [
          ...(history.get(m.from) || []),
          { role: 'user', content: prompt },
        ] }),
        signal: AbortSignal.timeout(120000),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
      const content = data?.choices?.[0]?.message?.content;
      const text = Array.isArray(content)
        ? content.map(c => typeof c === 'string' ? c : c?.text || '').join('').trim()
        : String(content || '').trim();
      if (!text) return m.reply.error(TEXT.noAnswer);
      const hist = [...(history.get(m.from) || []), { role: 'user', content: prompt }, { role: 'assistant', content: text }];
      history.set(m.from, hist.slice(-12)); saveHist();
      try {
        await baileysBridge.relayMessage(sock, m.from, {
          interactiveMessage: {
            body: { text: '\u200b' },
            footer: { text },
            header: { hasMediaAttachment: false },
            nativeFlowMessage: { messageParamsJson: '{}', buttons: [], messageVersion: 1 },
            contextInfo: { mentionedJid: [], forwardingScore: 0, isForwarded: false, forwardOrigin: 0 },
          },
        }, { quoted: buildBrandContactQuote() });
        return;
      } catch {}
      return m.reply(text, { skipBox: true, skipResponseMode: true });
    } catch (e) {
      return m.reply.error(fill(TEXT.failed, { error: e.message }));
    }
  },
};
