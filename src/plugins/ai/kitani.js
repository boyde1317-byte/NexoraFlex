/**
 * kitani.js — .kitani
 *
 * OpenAI-compatible chat command backed by Kitani's free tier
 * (Qwen4 35B-A3B Uncensored, 200 requests/day).
 * Needs KITANI_API_KEY in the host env; dormant without it.
 */

import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Chat with Kitani Qwen4 35B Uncensored (free). Usage: .kitani <question> or reply to a message.",
  askSomethingExample: "Ask Kitani something.\n\nExample:\n{prefix}kitani explain quantum computing simply",
  requestFailedError: "Kitani request failed: {error}",
  invalidJsonResponseHttp: "invalid JSON response (HTTP {status})",
  missingApiKey: "Kitani is not set up yet. Ask the owner to add KITANI_API_KEY.",
  rejectedApiKey: "Kitani rejected the API key. Ask the owner to update it.",
  dailyLimit: "Kitani free limit reached for today (200 requests/day). Try again after 00:00 UTC, or use .abl / .ai.",
  returnedNoAnswer: "Kitani returned no answer",
};

const API_URL = 'https://api.kitani.ai/v1/chat/completions';
const DEFAULT_MODEL = 'qwen/qwen4-35b-a3b-uncensored';
const REQUEST_TIMEOUT_MS = 60_000;
// Free tier caps: 32,768 input tokens, 4,096 output tokens per request.
const MAX_OUTPUT_TOKENS = 4096;
const MAX_INPUT_CHARS = 100_000;

function getInput(m, args = []) {
  const quoted = String(m.quoted?.text || '').trim();
  const asked = args.join(' ').trim();
  if (quoted && asked) return `${quoted}\n\n${asked}`;
  return quoted || asked;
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

async function requestKitani(prompt) {
  const apiKey = String(process.env.KITANI_API_KEY || '').trim();
  if (!apiKey) throw new Error(TEXT.missingApiKey);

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
        model: process.env.KITANI_MODEL || DEFAULT_MODEL,
        messages: [{ role: 'user', content: prompt.slice(0, MAX_INPUT_CHARS) }],
        max_tokens: MAX_OUTPUT_TOKENS,
      }),
      signal: controller.signal,
    });

    const raw = await response.text();
    let data;
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error(fill(TEXT.invalidJsonResponseHttp, { status: response.status }));
    }

    if (!response.ok) {
      if (response.status === 429) throw new Error(TEXT.dailyLimit);
      if (response.status === 401 || response.status === 403) {
        throw new Error(`${TEXT.rejectedApiKey} (HTTP ${response.status}: ${getErrorDetail(data, response.status).slice(0, 160)})`);
      }
      throw new Error(getErrorDetail(data, response.status).slice(0, 300));
    }

    const reply = extractReply(data);
    if (!reply) throw new Error(TEXT.returnedNoAnswer);
    return reply;
  } finally {
    clearTimeout(timer);
  }
}

export default {
  name: 'kitani',
  aliases: ['kit'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 5000,

  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const input = getInput(m, args);
    if (!input) {
      return await m.reply(fill(TEXT.askSomethingExample, { prefix: p }));
    }

    await m.react('⏳').catch(() => {});
    try {
      const reply = await requestKitani(input);
      await m.react('✅').catch(() => {});
      return await m.reply(reply);
    } catch (error) {
      await m.react('❌').catch(() => {});
      console.error('[kitani]', error?.message || error);
      return await m.reply.error(fill(TEXT.requestFailedError, { error: error?.message || 'unknown error' }));
    }
  },
};

export { API_URL, DEFAULT_MODEL, extractReply, getInput, requestKitani };
