import capabilities from '../../core/capabilities.js';
import { baileysBridge } from '../../core/baileysBridge.js';
import { richTableCard, mixedCard } from '../../lib/interactiveKit.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { getAiClient, hasApiKey } from '../../assets/aiClient.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Dictionary card with meanings table and audio pronunciation.',
  usage: 'Usage: `{prefix}define <word>`\n\nExamples:\n• `{prefix}define serendipity` — meanings table + example, and the pronunciation plays if a recording exists\n• `{prefix}define say quixotic` — just the audio\n\nUnknown words (slang, brand-new terms) fall back to AI definitions.',
  footer: '{botName} • Dictionary',
  noAudio: 'No audio recording for "{word}" in the dictionary — try `{prefix}define {word}` for the meanings.',
  audioFailed: 'Could not send the pronunciation audio.',
  emptyWord: 'Give me a word to define.',
  unreachable: 'The dictionary service is unreachable right now, and no AI fallback is set up.',
  notInDictionary: '"{word}" is not in the dictionary, and no AI fallback is set up.',
  aiUnknown: 'Even the AI doesn\'t know "{word}" — is that a typo?',
  wordTitle: '📕 *{word}*\n_{phonetic}_',
  aiDefinition: 'AI definition',
  meaningsTitle: '📖 MEANINGS — {word}',
  aiFooterUnreachable: '{botName} • AI Dictionary • dictionary service unreachable',
  aiFooterUnknown: '{botName} • AI Dictionary • not in the standard dictionary',
  meaningRow: '*{type}*\n{definition}{example}',
  exampleLine: '\n_“{example}”_',
  exampleBlock: '💬 _“{example}”_\n\n',
  synonymsLine: '🔗 *Synonyms:* {synonyms}',
  synonymsBlock: '🔗 *Synonyms:* {synonyms}\n\n',
  exampleSynonyms: '{example}{synonyms}',
  aiFooter: '{botName} • AI Dictionary',
  action: 'Definition',
  tapToHear: ' • tap the 🔊 button to hear it',
  tableFooter: '{botName} • Dictionary • {count} meanings',
  sourceTitle: 'Dictionary entry — {word}',
  sourcesText: '📖 Sources for "{word}"',
  sourcesFooter: '{botName} • Dictionary • Rich Citations V2',
  pronounceButton: '🔊 Pronounce',
  copyButton: '📋 Copy Meanings',
  fullEntryButton: '📖 Full Entry',
  cardText: '{example}{synonyms}{audioNote}',
  audioSent: '🔊 Pronunciation sent above — tap the button to replay.',
  noAudioNote: '_(No audio recording for this word.)_',
  labels: { type: 'Type', meaning: 'Meaning' },
};

const MAX_ROWS = 6;

async function fetchEntriesOnce(word) {
  const res = await fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
    { signal: AbortSignal.timeout(8000) },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Dictionary returned HTTP ${res.status}.`);
  return res.json();
}

// dictionaryapi.dev is flaky: retry once; a 404 is definitive.
async function fetchEntries(word) {
  try {
    return await fetchEntriesOnce(word);
  } catch (err) {
    if (err.message.includes('HTTP 404')) return null;
    await new Promise(r => setTimeout(r, 1500));
    return fetchEntriesOnce(word);
  }
}

function distill(entries) {
  const rows = [];
  let example = null;
  const synonyms = new Set();
  for (const entry of entries) {
    for (const meaning of entry.meanings || []) {
      for (const def of meaning.definitions || []) {
        if (rows.length < MAX_ROWS && def.definition) {
          rows.push({ type: meaning.partOfSpeech, definition: def.definition });
        }
        if (!example && def.example) example = def.example;
        if (rows.length >= MAX_ROWS) break;
      }
      (meaning.synonyms || []).slice(0, 5).forEach(s => synonyms.add(s));
      if (rows.length >= MAX_ROWS) break;
    }
    if (rows.length >= MAX_ROWS) break;
  }
  return { rows, example, synonyms: [...synonyms].slice(0, 8) };
}

function findAudio(entries) {
  for (const entry of entries) {
    for (const ph of entry.phonetics || []) {
      if (ph.audio && /^https/.test(ph.audio)) return { url: ph.audio, text: entry.phonetic || ph.text };
    }
  }
  return null;
}

async function sendPronunciation({ m, sock, url }) {
  try {
    await sock.sendMessage(m.from, { audio: { url }, mimetype: 'audio/mpeg', ptt: false }, { quoted: m });
    return true;
  } catch (err) {
    console.warn('[define] pronunciation send failed:', err.message);
    return false;
  }
}

export default {
  name: 'define',
  aliases: ['definition', 'dict', 'dictionary', 'meaning'],
  category: 'general',
  description: TEXT.description,
  cooldown: 6000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const sub = args[0]?.toLowerCase();

    if (!args.length) {
      return await m.reply.info(fill(TEXT.usage, { prefix: p }), fill(TEXT.footer, { botName: brand.name }));
    }

    await withReactionStatus(m, async () => {
      if (sub === 'say' && args[1]) {
        const word = args[1].replace(/[^\p{L}\p{N}'-]/gu, '');
        let entries = null;
        try { entries = await fetchEntries(word); } catch { entries = null; }
        const audio = entries ? findAudio(entries) : null;
        if (!audio) {
          return await m.reply.error(fill(TEXT.noAudio, { word, prefix: p }));
        }
        const ok = await sendPronunciation({ m, sock, url: audio.url });
        if (!ok) return await m.reply.error(TEXT.audioFailed);
        return;
      }

      const word = args.join(' ').replace(/[^\p{L}\p{N}'\s-]/gu, '').trim();
      if (!word) return await m.reply.error(TEXT.emptyWord);

      let entries = null;
      let unreachable = false;
      try {
        entries = await fetchEntries(word);
      } catch {
        unreachable = true;
      }

      if (!entries?.length) {
        if (!hasApiKey()) {
          return await m.reply.error(
            unreachable ? TEXT.unreachable : fill(TEXT.notInDictionary, { word })
          );
        }
        try {
          const ai = getAiClient();
          const res = await ai.models.generateContent({
            model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
            contents:
              `Define the word or slang term "${word}". Reply with ONLY a JSON object: ` +
              `{"phonetic": "…", "meanings": [{"type": "part of speech", "definition": "…", "example": "…"}], "synonyms": ["…"]}. ` +
              `2-4 meanings. If it is not a real word or term, reply {"error": "not a word"}.`,
          });
          const raw = (res?.candidates?.[0]?.content?.parts || []).map(x => x.text).filter(Boolean).join('').trim();
          const json = JSON.parse((raw.match(/\{[\s\S]*\}/) || ['{}'])[0]);
          if (json.error || !json.meanings?.length) {
            return await m.reply.error(fill(TEXT.aiUnknown, { word }));
          }
          await sock.sendMessage(m.from, {
            text: fill(TEXT.wordTitle, { word: word.toUpperCase(), phonetic: json.phonetic || TEXT.aiDefinition }),
          }, { quoted: m });
          try {
            await richTableCard(sock, m.from, {
              title: fill(TEXT.meaningsTitle, { word: word.toUpperCase() }),
              headers: [TEXT.labels.type, TEXT.labels.meaning],
              rows: json.meanings.map(x => [x.type || '—', String(x.definition || '').slice(0, 120)]),
              footer: fill(unreachable ? TEXT.aiFooterUnreachable : TEXT.aiFooterUnknown, { botName: brand.name }),
            }, { quoted: m });
          } catch {
            await sock.sendMessage(m.from, {
              text: json.meanings.map(x => fill(TEXT.meaningRow, { type: x.type, definition: x.definition, example: x.example ? fill(TEXT.exampleLine, { example: x.example }) : '' })).join('\n\n'),
            }, { quoted: m });
          }
          const ex = json.meanings.find(x => x.example)?.example;
          if (ex || json.synonyms?.length) {
            await mixedCard(sock, m.from, {
              text: fill(TEXT.exampleSynonyms, {
                example: ex ? fill(TEXT.exampleBlock, { example: ex }) : '',
                synonyms: json.synonyms?.length ? fill(TEXT.synonymsLine, { synonyms: json.synonyms.join(', ') }) : '',
              }).trim(),
              footer: fill(TEXT.aiFooter, { botName: brand.name }),
            }, [], { quoted: m });
          }
          return;
        } catch (err) {
          return await m.reply.error(fill(strings.common.failedAction, { action: TEXT.action, error: err.message }));
        }
      }

      const { rows, example, synonyms } = distill(entries);
      const audio = findAudio(entries);
      const phonetic = entries[0].phonetic || (entries[0].phonetics || []).find(x => x.text)?.text || '';

      await sock.sendMessage(m.from, {
        text: fill(TEXT.wordTitle, { word: entries[0].word.toUpperCase(), phonetic: phonetic + (audio ? TEXT.tapToHear : '') }),
      }, { quoted: m });

      if (rows.length) {
        try {
          await richTableCard(sock, m.from, {
            title: fill(TEXT.meaningsTitle, { word: entries[0].word.toUpperCase() }),
            headers: [TEXT.labels.type, TEXT.labels.meaning],
            rows: rows.map(r => [r.type, r.definition.length > 120 ? r.definition.slice(0, 117) + '…' : r.definition]),
            footer: fill(TEXT.tableFooter, { botName: brand.name, count: rows.length }),
          }, { quoted: m });
        } catch {
          await sock.sendMessage(m.from, {
            text: rows.map(r => fill(TEXT.meaningRow, { type: r.type, definition: r.definition, example: '' })).join('\n\n'),
          }, { quoted: m });
        }
      }

      const sources = [];
      for (const entry of entries) {
        for (const url of entry.sourceUrls || []) {
          if (url && !sources.some(s => s.url === url)) {
            sources.push({ title: fill(TEXT.sourceTitle, { word: (entry.word || word).toUpperCase() }), url });
          }
        }
      }
      if (capabilities.richResponse && sources.length >= 2) {
        try {
          await baileysBridge.sendRichLinks(sock, m.from, {
            text: fill(TEXT.sourcesText, { word }),
            links: sources.slice(0, 6),
            footer: fill(TEXT.sourcesFooter, { botName: brand.name }),
          }, { quoted: m });
        } catch (err) {
          console.warn('[define] sources card failed:', err.message);
        }
      }

      const buttons = [];
      if (audio) buttons.push({ kind: 'action', label: TEXT.pronounceButton, cmd: `${p}define say ${entries[0].word}` });
      buttons.push({ kind: 'copy', label: TEXT.copyButton, value: rows.map(r => `${r.type}: ${r.definition}`).join('\n') });
      if (entries[0].sourceUrls?.[0]) {
        buttons.push({ kind: 'url', label: TEXT.fullEntryButton, url: entries[0].sourceUrls[0], useWebview: true });
      }

      await mixedCard(sock, m.from, {
        text: fill(TEXT.cardText, {
          example: example ? fill(TEXT.exampleBlock, { example }) : '',
          synonyms: synonyms.length ? fill(TEXT.synonymsBlock, { synonyms: synonyms.join(', ') }) : '',
          audioNote: audio ? TEXT.audioSent : TEXT.noAudioNote,
        }).trim(),
        footer: fill(TEXT.footer, { botName: brand.name }),
      }, buttons, { quoted: m });

      if (audio) await sendPronunciation({ m, sock, url: audio.url });
    });
  },
};
