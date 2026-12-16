import { config } from '../../config/index.js';
import { db } from '../database/db.js';

function normalizePrefixes(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .filter(prefix => typeof prefix === 'string')
    .map(prefix => prefix.trim())
    .filter(prefix => prefix.length > 0 && prefix.length <= 3 && !/[a-zA-Z0-9]/.test(prefix))
  )];
}

/** Resolve the saved runtime prefix settings, falling back to the boot config. */
export function getPrefixSettings() {
  const saved = db.getSettings()?.prefix;
  const hasSavedSetting = Array.isArray(saved);
  const prefixes = hasSavedSetting ? normalizePrefixes(saved) : normalizePrefixes(config.prefix);
  const noPrefix = hasSavedSetting && prefixes.length === 0;
  const defaults = normalizePrefixes(config.prefix);

  return {
    prefixes,
    noPrefix,
    // In no-prefix mode, configured defaults remain accepted as an optional
    // convenience so old saved menus and copied commands do not suddenly break.
    acceptedPrefixes: noPrefix ? defaults : prefixes,
    displayPrefix: prefixes[0] || defaults[0] || '.',
  };
}

/** Parse one message as a possible command; no-prefix mode returns ordinary text too. */
export function parseCommandInput(body, settings = getPrefixSettings()) {
  const text = String(body ?? '').trimStart();
  if (!text.trim()) return null;

  const prefix = settings.acceptedPrefixes.find(candidate => candidate && text.startsWith(candidate));
  if (prefix) {
    return {
      prefix,
      text: text.slice(prefix.length).trim(),
      hadPrefix: true,
      noPrefixMode: settings.noPrefix,
    };
  }

  if (settings.noPrefix) {
    return { prefix: '', text: text.trim(), hadPrefix: false, noPrefixMode: true };
  }

  return null;
}
