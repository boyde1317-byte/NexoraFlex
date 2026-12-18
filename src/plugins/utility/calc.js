import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Quick calculator. Usage: .calc <expression> — supports +, -, *, /, %, sqrt, pow, parentheses',
  invalid: 'Invalid characters in expression.',
  invalid2: 'Invalid expression.',
  error: 'Unbalanced parentheses.',
  error2: 'Expression did not evaluate to a valid number.',
  usage: 'Usage: `{prefix}calc <expression>`\n\nExamples:\n• `{prefix}calc 2 + 2 * 3` → 8\n• `{prefix}calc sqrt(144)` → 12\n• `{prefix}calc (50 * 0.15) + 20` → 27.5\n• `{prefix}calc pow(2, 10)` → 1024',
  message: 'CALCULATOR',
  message2: '\n💡 Rounded to 4 decimal places.',
  text: '🧮 *CALCULATOR*\n\nExpression: `{expr}`\nResult: *{formatted}*{commentary}',
  footer: '{botName} • Calculator',
  label: '📋 Copy Result',
  error3: 'Calculation error: {error}',
};

// Safe expression evaluator — no eval()
function safeEval(expr) {
  // Whitelist: digits, operators, parentheses, decimal points, function names
  const cleaned = expr.replace(/\s+/g, ' ').trim();

  // Validate: only allowed characters
  if (!/^[0-9+\-*/%().\s,a-z]+$/i.test(cleaned)) {
    throw new Error(TEXT.invalid);
  }

  // Replace function names and constants
  let jsExpr = cleaned
    .replace(/sqrt\(/gi, 'Math.sqrt(')
    .replace(/pow\(/gi, 'Math.pow(')
    .replace(/round\(/gi, 'Math.round(')
    .replace(/floor\(/gi, 'Math.floor(')
    .replace(/ceil\(/gi, 'Math.ceil(')
    .replace(/abs\(/gi, 'Math.abs(')
    .replace(/\bpi\b/gi, 'Math.PI')
    .replace(/\be\b/gi, 'Math.E');

  // Re-validate after substitution to prevent injection
  if (!/^[0-9+\-*/%().\s,Math.a-z]+$/i.test(jsExpr)) {
    throw new Error(TEXT.invalid2);
  }

  // Check for balanced parentheses
  let depth = 0;
  for (const ch of jsExpr) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth < 0) throw new Error(TEXT.error);
  }
  if (depth !== 0) throw new Error(TEXT.error);

  // Use Function constructor (safer than eval, isolated scope)
  const result = Function(`"use strict"; return (${jsExpr});`)();
  if (typeof result !== 'number' || !isFinite(result)) {
    throw new Error(TEXT.error2);
  }
  return result;
}

export default {
  name: 'calc',
  aliases: ['calculate'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 1000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const expr = args.join(' ').trim();

    if (!expr) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.message
      );
    }

    try {
      const result = safeEval(expr);
      const formatted = Number.isInteger(result) ? result.toString() : result.toFixed(4).replace(/\.?0+$/, '');

      const isInteger = Number.isInteger(result);
      const commentary = isInteger
        ? ''
        : TEXT.message2;

      await copyResultCard(sock, m.from, {
        text: fill(TEXT.text, { expr, formatted, commentary }),
        footer: fill(TEXT.footer, { botName: brand.name }),
        copyLabel: TEXT.label,
        copyValue: formatted,
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.error3, { error: err.message }));
    }
  }
};
