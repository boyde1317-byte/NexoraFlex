import aiCommand from './ai.js';

// Edit text here
const TEXT = {
  description: 'Abliterator AI, same as .ai. Usage: .abl <question> | .abl kimi <question> | .abl off/reset',
  noKey: 'Abliterator API key not set. Owner: create one at abliterator.ai/keys and set ABLITERATOR_API_KEY.',
};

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
  execute: async (ctx) => {
    if (!String(process.env.ABLITERATOR_API_KEY || '').trim()) return ctx.m.reply.error(TEXT.noKey);
    const args = [...ctx.args];
    let model = MODELS.deepseek;
    if (args[0] && MODELS[args[0].toLowerCase()]) model = MODELS[args.shift().toLowerCase()];
    ctx.m._ablBackend = true;
    ctx.m._ablModel = model;
    return aiCommand.execute({ ...ctx, args });
  },
};
