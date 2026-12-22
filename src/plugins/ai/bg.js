// Edit text here
const TEXT = {
  description: 'Chat via bansos.gratis. Usage: .bg <message> | .bg opus|gpt|gemini|kimi|glm <message>',
  usage: 'Usage: `.bg <message>`\nModels: `.bg opus|fable|gpt|gemini|qwen|kimi|glm|minimax|deepseek <message>`',
  noKey: 'BANSOS_API_KEY is not set on the host.',
  failed: '⨯ BG failed: {error}',
};

const MODELS = {
  opus: 'claude-opus-5.5',
  fable: 'claude-fable-5.2',
  gpt: 'gpt-6.3-astra',
  sol: 'gpt-6.2-sol',
  gemini: 'gemini-4-carbon',
  neon: 'gemini-4-neon',
  qwen: 'qwen4-max',
  kimi: 'kimi-k3.1-pro',
  glm: 'glm-5.4',
  minimax: 'minimax-m4',
  deepseek: 'deepseek-v4.1-flash-1214',
};

export default {
  name: 'bg',
  aliases: ['bansos'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, args }) => {
    const key = process.env.BANSOS_API_KEY;
    if (!key) return m.reply(TEXT.noKey);
    let model = MODELS.deepseek;
    let prompt = args.join(' ').trim();
    if (MODELS[args[0]?.toLowerCase()]) {
      model = MODELS[args[0].toLowerCase()];
      prompt = args.slice(1).join(' ').trim();
    }
    if (!prompt) return m.reply(TEXT.usage);
    try {
      let lastError;
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await fetch('https://bansos.gratis/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }] }),
          signal: AbortSignal.timeout(120000),
        });
        const json = await res.json().catch(() => null);
        const text = json?.choices?.[0]?.message?.content;
        if (text) return m.reply(text);
        lastError = json?.error?.message || `HTTP ${res.status}`;
        if (json?.error?.code !== 'LX-503-QUEUE') break;
        await new Promise(r => setTimeout(r, 8000));
      }
      throw new Error(lastError);
    } catch (e) {
      await m.reply(TEXT.failed.replace('{error}', e.message));
    }
  },
};
