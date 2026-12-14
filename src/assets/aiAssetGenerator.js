import axios from 'axios';

/**
 * AI image generation through Cloudflare Workers AI — the ONLY image
 * provider in this bot. Every image command (`.logo` and its themed
 * shortcuts, `.generateimage` / `.genimage` / `.imagine`, `.generateassets`,
 * and the asset manager's menu/welcome images) routes through here.
 *
 * Configuration (all via .env). Both the long CLOUDFLARE_* names and the
 * short CF_* names this deployment already used are accepted — the existing
 * CF_* credentials keep working without renaming anything:
 *
 *   account id  CLOUDFLARE_ACCOUNT_ID  |  CF_ACCOUNT_ID  |  CF_ACCOUNT
 *   api token   CLOUDFLARE_API_TOKEN   |  CLOUDFLARE_AI_TOKEN  |  CF_API_TOKEN  |  CF_AI_TOKEN  |  CF_TOKEN
 *   model       CLOUDFLARE_IMAGE_MODEL |  CF_IMAGE_MODEL     (default @cf/black-forest-labs/flux-1-schnell)
 *   steps       CLOUDFLARE_IMAGE_STEPS |  CF_IMAGE_STEPS     (1-8, default 4)
 *   toggle      CLOUDFLARE_ENABLED     |  CF_ENABLED         ("false" disables image generation)
 *
 * REST shape:
 *   POST https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{model}
 *   Authorization: Bearer <CLOUDFLARE_API_TOKEN>
 *   { "prompt": "...", "steps": 4 }
 *   → { "result": { "image": "<base64 jpeg>" }, "success": true, "errors": [], "messages": [] }
 *
 * Notes:
 *   • FLUX.1 [schnell] renders a fixed square frame; it takes no width/height
 *     parameters. The requested aspect ratio is passed as a composition hint
 *     inside the prompt instead, so callers keep their existing signatures.
 *   • Prompts are capped at 2048 characters by the model.
 *   • Some models return raw image bytes instead of a JSON envelope; both
 *     response shapes are handled.
 */

const DEFAULT_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const PROMPT_MAX = 2048;

/**
 * First non-empty env var from a list of accepted names. The bot's existing
 * Cloudflare setup is keyed on CF_API_TOKEN / CF_ACCOUNT_ID, so those are read
 * as first-class names — never require a rename to make images work.
 */
const firstEnv = (...names) => {
  for (const name of names) {
    const value = process.env[name];
    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return '';
};

const cloudflareEnabled = () => {
  const v = firstEnv('CLOUDFLARE_ENABLED', 'CF_ENABLED').toLowerCase();
  return v === '' || ['true', '1', 'yes', 'on', 'enabled'].includes(v);
};

const cloudflareAccountId = () =>
  firstEnv('CLOUDFLARE_ACCOUNT_ID', 'CF_ACCOUNT_ID', 'CF_ACCOUNT', 'CLOUDFLARE_ACCOUNT');

const cloudflareToken = () =>
  firstEnv(
    'CLOUDFLARE_API_TOKEN',
    'CLOUDFLARE_AI_TOKEN',
    'CF_API_TOKEN',
    'CF_AI_TOKEN',
    'CF_TOKEN',
  );

const cloudflareModel = () =>
  firstEnv('CLOUDFLARE_IMAGE_MODEL', 'CF_IMAGE_MODEL') || DEFAULT_MODEL;

function cloudflareSteps() {
  const n = Number.parseInt(firstEnv('CLOUDFLARE_IMAGE_STEPS', 'CF_IMAGE_STEPS'), 10);
  if (!Number.isFinite(n)) return 4;
  return Math.min(8, Math.max(1, n));
}

/** Turn an "W:H" aspect ratio into a phrasing the model can act on. */
function aspectHint(aspectRatio) {
  const [w, h] = String(aspectRatio || '1:1').split(':').map(Number);
  const valid = Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0;
  const ratio = valid ? w / h : 1;
  if (ratio > 1.3) return 'wide landscape composition, 16:9 framing';
  if (ratio < 0.77) return 'tall portrait composition, 9:16 framing';
  return 'square 1:1 composition';
}

function buildPrompt(prompt, aspectRatio) {
  const base = String(prompt || '').trim();
  const hint = aspectHint(aspectRatio);
  const full = base.toLowerCase().includes(hint.split(',')[0])
    ? base
    : `${base}. ${hint}.`;
  return full.slice(0, PROMPT_MAX);
}

function cloudflareErrorDetail(payload) {
  const errors = payload?.errors;
  if (Array.isArray(errors) && errors.length) {
    return errors.map((e) => e?.message || String(e)).filter(Boolean).join('; ');
  }
  if (typeof errors === 'string' && errors) return errors;
  return '';
}

async function generateWithCloudflare(prompt, aspectRatio) {
  const accountId = cloudflareAccountId();
  const token = cloudflareToken();

  if (!accountId || !token) {
    const missing = [
      !accountId && 'CLOUDFLARE_ACCOUNT_ID (or CF_ACCOUNT_ID)',
      !token && 'CLOUDFLARE_API_TOKEN (or CF_API_TOKEN)',
    ].filter(Boolean).join(' and ');
    throw new Error(`${missing} not set — add Cloudflare Workers AI credentials to .env`);
  }

  const model = cloudflareModel();
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;
  const body = { prompt: buildPrompt(prompt, aspectRatio), steps: cloudflareSteps() };

  const resp = await axios.post(url, body, {
    responseType: 'arraybuffer',
    timeout: 60000, // image diffusion is slower than text; still bounded
    maxContentLength: 15 * 1024 * 1024, // hard 15MB payload cap
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'NEXORA-MD/1.0',
    },
    validateStatus: () => true,
  });

  const contentType = String(resp.headers?.['content-type'] || '');
  const raw = Buffer.from(resp.data || []);

  if (resp.status === 401 || resp.status === 403) {
    throw new Error(`Cloudflare rejected the credentials (HTTP ${resp.status}) — check the API token (CLOUDFLARE_API_TOKEN / CF_API_TOKEN) has the Workers AI permission`);
  }
  if (resp.status === 429) {
    throw new Error('Cloudflare Workers AI rate limit or daily neuron quota hit — wait a moment and retry');
  }

  if (resp.status !== 200) {
    let detail = '';
    try {
      detail = cloudflareErrorDetail(JSON.parse(raw.toString('utf8')));
    } catch (_) { /* non-JSON body */ }
    throw new Error(`Cloudflare returned HTTP ${resp.status}${detail ? ` — ${detail}` : ''}`);
  }

  // Raw image bytes (some models / content types)
  if (contentType.startsWith('image/')) {
    if (raw.length < 1000 || raw.length > 15 * 1024 * 1024) {
      throw new Error('Cloudflare returned an empty, truncated or oversized image');
    }
    console.log(`[AI ASSET GENERATOR] Cloudflare image generated (${raw.length} bytes).`);
    return raw;
  }

  // Standard Workers AI envelope: { result: { image: "<base64>" }, success, errors }
  let payload;
  try {
    payload = JSON.parse(raw.toString('utf8'));
  } catch (_) {
    throw new Error('Cloudflare returned an unreadable response');
  }

  if (payload?.success === false) {
    const detail = cloudflareErrorDetail(payload);
    throw new Error(`Cloudflare image generation failed${detail ? ` — ${detail}` : ''}`);
  }

  const base64 = payload?.result?.image || payload?.image;
  if (typeof base64 !== 'string' || !base64) {
    const detail = cloudflareErrorDetail(payload);
    throw new Error(`Cloudflare returned no image${detail ? ` — ${detail}` : ''}`);
  }

  const buf = Buffer.from(base64, 'base64');
  if (buf.length < 1000 || buf.length > 15 * 1024 * 1024) {
    throw new Error('Cloudflare returned an empty, truncated or oversized image');
  }
  console.log(`[AI ASSET GENERATOR] Cloudflare image generated (${model}, ${buf.length} bytes).`);
  return buf;
}

export const aiAssetGenerator = {
  /**
   * Whether image generation is available for image commands.
   */
  isEnabled() {
    return cloudflareEnabled() && !!cloudflareAccountId() && !!cloudflareToken();
  },

  /**
   * Whether BOOT-TIME auto-generation of default assets is allowed.
   * Disabled: boot-time asset generation must not run automatically.
   */
  isBootGenerationEnabled() {
    return false;
  },

  /** Human-readable name of the provider the next call will use first. */
  primaryProvider() {
    return 'cloudflare';
  },

  /**
   * Generates an image from a prompt.
   * @param {string} prompt - Detailed description of the image to generate
   * @param {string} aspectRatio - "16:9", "1:1", "4:3", etc. (composition hint)
   * @returns {Promise<Buffer>} - Image Buffer
   */
  async generateImage(prompt, aspectRatio = '16:9') {
    if (!cloudflareEnabled()) {
      throw new Error('Image generation is disabled: set CLOUDFLARE_ENABLED (or CF_ENABLED) to true.');
    }
    return generateWithCloudflare(prompt, aspectRatio);
  }
};

export default aiAssetGenerator;
