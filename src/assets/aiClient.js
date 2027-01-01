import dotenv from 'dotenv';

dotenv.config();

/**
 * Single shared AI client factory. Every AI-related feature in this bot
 * (image generation, chat, code generation, etc.) MUST go through this
 * module — never instantiate a separate client or call another AI provider
 * directly. This keeps API-key sourcing in exactly one place.
 *
 * Text and vision requests use Groq's OpenAI-compatible API first, with
 * Cerebras (same gpt-oss-120b model, much faster) as an automatic fallback
 * when Groq fails and CEREBRAS_API_KEY is set. The Gemini-shaped call
 * surface is kept internally so existing consumers do not need to change.
 */

let aiClient = null;
let workingProvider = null; // memoized after the first successful call

const DEFAULT_TEXT_MODEL = 'openai/gpt-oss-120b';
const AI_REQUEST_TIMEOUT_MS = 120000;
const RETIRED_TEXT_MODELS = new Set([
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
]);

function usableTextModel(value) {
  const model = String(value || '').trim();
  return model && !RETIRED_TEXT_MODELS.has(model) ? model : DEFAULT_TEXT_MODEL;
}

const PROVIDERS = [
  {
    name: 'groq',
    kind: 'openai-compat',
    baseUrl: 'https://api.groq.com/openai/v1',
    resolveKey: () => process.env.GROQ_API_KEY || '',
    textModel: () => usableTextModel(process.env.GROQ_MODEL),
    visionModel: () => process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b',
    mapModel: (model) => model,
    fallbackModels: (primary, hasImage) => groqFallbackModels(primary, hasImage),
  },
  {
    // Optional fallback: set CEREBRAS_API_KEY to enable. Cerebras serves the
    // same gpt-oss-120b model as Groq's default, just without the openai/
    // prefix, at far higher speed. Trial tier is only 5 req/min, so this is
    // a rescue path when Groq is rate-limited, not the primary.
    name: 'cerebras',
    kind: 'openai-compat',
    baseUrl: 'https://api.cerebras.ai/v1',
    resolveKey: () => process.env.CEREBRAS_API_KEY || '',
    textModel: () => process.env.CEREBRAS_MODEL || 'gpt-oss-120b',
    visionModel: () => process.env.CEREBRAS_VISION_MODEL || 'qwen-3.8-27b',
    mapModel: (model, hasImage) => {
      if (model === 'openai/gpt-oss-120b' || model === 'gpt-oss-120b') return 'gpt-oss-120b';
      if (model === 'qwen/qwen3.8-27b' || model === 'qwen-3.8-27b') return 'qwen-3.8-27b';
      return hasImage ? 'qwen-3.8-27b' : 'gpt-oss-120b';
    },
    fallbackModels: () => [],
  },
];

export function hasApiKey() {
  return PROVIDERS.some((provider) => !!provider.resolveKey());
}

export function getActiveProviderName() {
  if (workingProvider) return workingProvider.name;
  return PROVIDERS.find((provider) => provider.resolveKey())?.name || null;
}

/* ---------- Gemini-shape normalization (shared helpers) ---------- */

// Accepts every shape callers use: plain string, {parts:[...]},
// [{role, parts:[...]}] multi-turn, or a bare array of raw parts.
function normalizeContents(contents) {
  const turns = [];
  const pushTurn = (role, parts) => turns.push({
    role,
    parts: parts.filter((p) => p?.text || p?.inlineData || p?.functionCall || p?.functionResponse),
  });

  if (typeof contents === 'string') {
    pushTurn('user', [{ text: contents }]);
  } else if (Array.isArray(contents)) {
    for (const item of contents) {
      if (typeof item === 'string') pushTurn('user', [{ text: item }]);
      else if (Array.isArray(item?.parts)) pushTurn(item.role === 'model' ? 'model' : item.role || 'user', item.parts);
      else if (item?.text || item?.inlineData) pushTurn('user', [item]);
    }
  } else if (contents?.parts) {
    pushTurn(contents.role === 'model' ? 'model' : contents.role || 'user', contents.parts);
  } else if (contents?.text || contents?.inlineData) {
    pushTurn('user', [contents]);
  }
  return turns;
}

function systemInstructionToText(systemInstruction) {
  if (!systemInstruction) return '';
  if (typeof systemInstruction === 'string') return systemInstruction;
  return (systemInstruction.parts || []).map((p) => p.text).filter(Boolean).join('\n');
}

// Gemini contents -> OpenAI messages. Returns { messages, hasImage }.
function toOpenAiMessages(contents, systemInstruction) {
  const messages = [];
  const sys = systemInstructionToText(systemInstruction);
  if (sys) messages.push({ role: 'system', content: sys });

  let hasImage = false;
  for (const turn of normalizeContents(contents)) {
    // Tool traffic: an assistant turn carrying calls, then one 'tool' turn per
    // result. OpenAI-shaped, so no schema translation is needed.
    const calls = turn.parts.filter((p) => p.functionCall).map((p, i) => ({
      id: p.functionCall.id || `call_${i}`,
      type: 'function',
      function: { name: p.functionCall.name, arguments: JSON.stringify(p.functionCall.args || {}) },
    }));
    if (calls.length) {
      messages.push({ role: 'assistant', content: null, tool_calls: calls });
      continue;
    }
    const results = turn.parts.filter((p) => p.functionResponse);
    if (results.length) {
      for (const r of results) {
        messages.push({
          role: 'tool',
          tool_call_id: r.functionResponse.id || 'call_0',
          content: typeof r.functionResponse.response === 'string'
            ? r.functionResponse.response
            : JSON.stringify(r.functionResponse.response ?? {}),
        });
      }
      continue;
    }
    const parts = [];
    for (const p of turn.parts) {
      if (p.text) parts.push({ type: 'text', text: p.text });
      else if (p.inlineData?.data) {
        hasImage = true;
        parts.push({
          type: 'image_url',
          image_url: { url: `data:${p.inlineData.mimeType || 'image/jpeg'};base64,${p.inlineData.data}` },
        });
      }
    }
    messages.push({
      role: turn.role === 'model' ? 'assistant' : turn.role,
      content: parts.length === 1 && parts[0].type === 'text' ? parts[0].text : parts,
    });
  }
  return { messages, hasImage };
}

// OpenAI chat completion -> Gemini response shape
// ({ candidates: [{ content: { parts: [{ text }] } }] }) so every
// consumer's extractText() keeps working.
function toGeminiShape(openaiResponse) {
  const choice = openaiResponse?.choices?.[0]?.message;
  const text = typeof choice?.content === 'string' ? choice.content
    : Array.isArray(choice?.content) ? choice.content.map((c) => c?.text).filter(Boolean).join('\n')
    : '';
  const toolCalls = Array.isArray(choice?.tool_calls) ? choice.tool_calls : [];
  const parts = [];
  if (text) parts.push({ text });
  for (const call of toolCalls) {
    let args = {};
    try { args = JSON.parse(call?.function?.arguments || '{}'); } catch { args = {}; }
    parts.push({ functionCall: { name: call?.function?.name, args, id: call?.id } });
  }
  return {
    text,
    functionCalls: parts.filter((p) => p.functionCall).map((p) => p.functionCall),
    candidates: [{ content: { parts }, role: 'model' }],
  };
}

/* ---------- per-provider clients ---------- */

const providerClients = new Map();

/**
 * Models to try after the primary one. Groq meters per model, so a separate
 * model usually still has headroom when the primary is rate limited.
 */
function groqFallbackModels(primary, hasImage) {
  const configured = String(process.env.GROQ_FALLBACK_MODELS || '').split(',').map((m) => m.trim()).filter(Boolean);
  const defaults = hasImage
    ? ['qwen/qwen3.8-27b', 'meta-llama/llama-4-scout-17b-16e-instruct']
    : ['openai/gpt-oss-20b', 'meta-llama/llama-4-scout-17b-16e-instruct'];
  return [...new Set([...configured, ...defaults].map((model) => usableTextModel(model)))]
    .filter((m) => m !== primary);
}

function buildOpenAiCompatClient(provider) {
  return {
    models: {
      async generateContent({ model, contents, config }) {
        const { messages, hasImage } = toOpenAiMessages(contents, config?.systemInstruction);
        // Legacy Gemini model names map to Groq's configured text/vision model.
        const requestedModel = (model || '').startsWith('gemini') ? '' : model;
        const rawModel = !requestedModel || RETIRED_TEXT_MODELS.has(requestedModel)
          ? (hasImage ? provider.visionModel() : provider.textModel())
          : requestedModel;
        const mappedModel = provider.mapModel(rawModel, hasImage);

        const buildBody = (modelName) => {
          const body = { model: modelName, messages };
          if (config?.maxOutputTokens) body.max_tokens = config.maxOutputTokens;
          if (typeof config?.temperature === 'number') body.temperature = config.temperature;
          if (/gpt-oss|qwen3|deepseek-r1/.test(modelName)) body.reasoning_effort = config?.reasoningEffort || 'high';
          if (Array.isArray(config?.tools) && config.tools.length) {
            body.tools = config.tools;
            body.tool_choice = config.toolChoice || 'auto';
          }
          return body;
        };

        // Groq meters rate limits per model, so a 429 on the primary model is
        // recoverable: retry once on each fallback model before giving up.
        const models = [mappedModel, ...provider.fallbackModels(mappedModel, hasImage)];
        let lastError;
        for (const modelName of models) {
          const res = await fetch(`${provider.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${provider.resolveKey()}`,
            },
            body: JSON.stringify(buildBody(modelName)),
            // Search/tool-enabled turns can involve several provider-side
            // reasoning steps. Allow the full two minutes before aborting,
            // while still preventing a permanently hung request.
            signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
          });

          if (res.ok) {
            if (modelName !== mappedModel) console.warn(`[aiClient] ${mappedModel} unavailable, answered with ${modelName}`);
            return toGeminiShape(await res.json());
          }

          const detail = await res.text().catch(() => '');
          lastError = new Error(`${provider.name} API error ${res.status}: ${String(detail).slice(0, 300)}`);
          // A retired/unknown model is recoverable: continue to the next
          // configured model instead of surfacing a misleading 404 to chat.
          // Rate limits and transient provider errors are also recoverable;
          // authentication and other malformed requests are not.
          if (![404, 429, 503, 502, 500].includes(res.status)) break;
        }
        throw lastError;
      },
    },
  };
}

function clientFor(provider) {
  if (!providerClients.has(provider.name)) {
    providerClients.set(provider.name, buildOpenAiCompatClient(provider));
  }
  return providerClients.get(provider.name);
}

const IMAGE_ONLY_MSG = 'Image generation is not available through Groq. Configure the separate image provider for image-generation commands.';

export function getAiClient() {
  if (aiClient) return aiClient;

  aiClient = {
    models: {
      async generateContent(args) {
        const isImageGen = !!args?.config?.imageConfig || (args?.model || '').includes('image');

        if (isImageGen) throw new Error(IMAGE_ONLY_MSG);

        const providers = PROVIDERS.filter((provider) => provider.resolveKey());
        if (!providers.length) throw new Error('No AI provider configured. Set GROQ_API_KEY (or CEREBRAS_API_KEY) in .env.');
        let lastError;
        for (const provider of providers) {
          try {
            const res = await clientFor(provider).models.generateContent(args);
            if (workingProvider !== provider) {
              workingProvider = provider;
              console.log(`[AI CLIENT] Provider active: ${provider.name}`);
            }
            return res;
          } catch (e) {
            lastError = e;
            if (providers.length > 1) console.warn(`[aiClient] ${provider.name} failed (${e.message}), trying next provider`);
          }
        }
        workingProvider = null;
        throw lastError;
      },
    },
  };

  return aiClient;
}

export default { getAiClient, hasApiKey, getActiveProviderName };
