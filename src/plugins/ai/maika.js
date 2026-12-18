/**
 * maika.js — .maika / .maikaverse
 *
 * OpenAI-compatible chat command backed by MaikaVerse.
 */

import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Chat with MaikaVerse DeepSeek V4 Flash. Usage: .maika <question> or reply to a message.",
  askMaikaSomethingExample: "Ask Maika something.\n\nExample:\n{prefix}maika explain quantum computing simply",
  maikaverseRequestFailedError: "MaikaVerse request failed: {error}",
  invalidJsonResponseHttp: "invalid JSON response (HTTP {status})",
  maikaverseRejectedApiKey: "MaikaVerse rejected the API key. Ask the owner to update it.",
  maikaverseReturnedNoAnswer: "MaikaVerse returned no answer",
  maikaverseRejectedAvailableApi: "MaikaVerse rejected the available API keys. Ask the owner to update them.",
};

const API_URL = 'https://maikaverse.cv/v1/chat/completions';
const DEFAULT_MODEL = 'deepseek-v4-1-flash-1214-uncensored';
const PUBLIC_API_KEY = 'BansosAdmin';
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

function getErrorDetail(data, status) {
  return String(data?.error?.message || data?.error || data?.message || `HTTP ${status}`);
}

function isInvalidApiKey(status, detail) {
  if (status === 401) return true;
  return /\b(?:invalid|expired|revoked|unknown)\b.{0,60}\b(?:gateway\s+)?api\s+key\b|\b(?:gateway\s+)?api\s+key\b.{0,60}\b(?:invalid|expired|revoked|unknown)\b/i.test(detail);
}

async function requestMaika(prompt) {
  const configuredKey = String(process.env.MAIKAVERSE_API_KEY || '').trim();
  const apiKeys = [...new Set([configuredKey, PUBLIC_API_KEY].filter(Boolean))];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    for (let index = 0; index < apiKeys.length; index += 1) {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKeys[index]}`,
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
        throw new Error(fill(TEXT.invalidJsonResponseHttp, { status: (response.status) }));
      }

      if (!response.ok) {
        const detail = getErrorDetail(data, response.status);
        if (isInvalidApiKey(response.status, detail)) {
          if (index + 1 < apiKeys.length) {
            console.warn('[maika] configured API key rejected; retrying bundled fallback');
            continue;
          }
          throw new Error(TEXT.maikaverseRejectedApiKey);
        }
        throw new Error(detail.slice(0, 300));
      }

      const reply = extractReply(data);
      if (!reply) throw new Error(TEXT.maikaverseReturnedNoAnswer);
      return reply;
    }

    throw new Error(TEXT.maikaverseRejectedAvailableApi);
  } finally {
    clearTimeout(timer);
  }
}

export default {
  name: 'maika',
  aliases: ['maikaverse', 'mika'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 5000,

  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const input = getInput(m, args);
    if (!input) {
      return await m.reply(fill(TEXT.askMaikaSomethingExample, { prefix: (p) }));
    }

    await m.react('⏳').catch(() => {});
    try {
      const reply = await requestMaika(input);
      await m.react('✅').catch(() => {});
      return await m.reply(reply);
    } catch (error) {
      await m.react('❌').catch(() => {});
      console.error('[maika]', error?.message || error);
      return await m.reply.error(fill(TEXT.maikaverseRequestFailedError, { error: (error?.message || 'unknown error') }));
    }
  },
};

export { API_URL, DEFAULT_MODEL, PUBLIC_API_KEY, extractReply, requestMaika };
