/**
 * maika.js — .maika / .maikaverse
 *
 * OpenAI-compatible chat command backed by MaikaVerse.
 */

const API_URL = 'https://maikaverse.cv/v1/chat/completions';
const DEFAULT_MODEL = 'deepseek-v4-1-flash-1214-uncensored';
const REQUEST_TIMEOUT_MS = 60_000;

function getInput(m, args = []) {
  return String(m.quoted?.text || args.join(' ') || '').trim();
}

function extractReply(data) {
  const content = data?.choices?.[0]?.message?.content;
  if (Array.isArray(content)) {
    return content.map((part) => typeof part === 'string' ? part : part?.text || '').join('').trim();
  }
  return typeof content === 'string' ? content.trim() : '';
}

async function requestMaika(prompt) {
  const apiKey = String(process.env.MAIKAVERSE_API_KEY || '').trim();
  if (!apiKey) throw new Error('MAIKAVERSE_API_KEY is not configured');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.MAIKAVERSE_MODEL || DEFAULT_MODEL,
        messages: [{ role: 'user', content: prompt }],
        reasoning_effort: process.env.MAIKAVERSE_REASONING_EFFORT || 'none',
      }),
      signal: controller.signal,
    });

    const raw = await response.text();
    let data;
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error(`invalid JSON response (HTTP ${response.status})`);
    }

    if (!response.ok) {
      const detail = data?.error?.message || data?.message || `HTTP ${response.status}`;
      throw new Error(String(detail).slice(0, 300));
    }

    const reply = extractReply(data);
    if (!reply) throw new Error('MaikaVerse returned no answer');
    return reply;
  } finally {
    clearTimeout(timer);
  }
}

export default {
  name: 'maika',
  aliases: ['maikaverse', 'mika'],
  category: 'ai',
  description: 'Chat with MaikaVerse DeepSeek V4 Flash. Usage: .maika <question> or reply to a message.',
  cooldown: 5000,

  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const input = getInput(m, args);
    if (!input) {
      return await m.reply(`Ask Maika something.\n\nExample:\n${p}maika explain quantum computing simply`);
    }

    if (!process.env.MAIKAVERSE_API_KEY) {
      return await m.reply.error('MaikaVerse is not configured. Set MAIKAVERSE_API_KEY in the app secrets.');
    }

    await m.react('⏳').catch(() => {});
    try {
      const reply = await requestMaika(input);
      await m.react('✅').catch(() => {});
      return await m.reply(reply);
    } catch (error) {
      await m.react('❌').catch(() => {});
      console.error('[maika]', error?.message || error);
      return await m.reply.error(`MaikaVerse request failed: ${error?.message || 'unknown error'}`);
    }
  },
};

export { API_URL, DEFAULT_MODEL, extractReply, requestMaika };
