import { getRandomResponse } from '../nexora-messages.js';
import { strings, fill } from '../../config/strings.js';
import { getSetting } from './settingsService.js';
import { detectLocale, languageForCountry } from './countryLanguage.js';

export const LANGUAGES = {
  en: { name: 'English', flag: '🇬🇧' },
  id: { name: 'Indonesia', flag: '🇮🇩' },
  es: { name: 'Español',   flag: '🇪🇸' },
  pt: { name: 'Português', flag: '🇵🇹' },
};

const CODE_ALIASES = {
  english: 'en', inggris: 'en',
  indonesian: 'id', indonesia: 'id', indo: 'id',
  spanish: 'es', espanol: 'es',
  portuguese: 'pt', portugues: 'pt', brasil: 'pt',
};

export function normalizeLang(input) {
  if (!input) return null;
  const code = String(input).toLowerCase().trim();
  if (LANGUAGES[code]) return code;
  return CODE_ALIASES[code] || null;
}

// Language order: group choice, user choice, country, bot default, English.
export function getChatLanguage({ db, from, isGroup, config }) {
  try {
    if (db && from && isGroup) {
      const g = db.getGroup(from);
      if (g?.language && LANGUAGES[g.language]) return g.language;
    }
  } catch (_) { /* fall through */ }

  if (db && from && !isGroup) {
    try {
      const user = db.getUser(from);
      if (user?.language && LANGUAGES[user.language]) return user.language;
      // A stored country (written on first contact) is cheaper than re-parsing
      // the JID, and it is what .language shows the person.
      const stored = user?.country ? languageForCountry(user.country) : null;
      if (stored) return stored;
    } catch (_) { /* fall through to detection */ }

    const detected = detectLocale(from);
    if (detected.known) return detected.language;
  }

  if (db) {
    // The .language command (owner DM path) writes via settingsService, which
    // stores it under the settings record's overrides key. This runs on every
    // message, so a settings layer that is not ready yet must not throw.
    try {
      const ov = getSetting('language', { db, config });
      if (ov && LANGUAGES[ov]) return ov;
    } catch (_) { /* fall through to English */ }
  }
  return 'en';
}

// Shapes mirror nexora-messages.js: string | Array<string|function>.
// English is intentionally absent here — it IS nexora-messages.js.
export const TRANSLATIONS = {
  id: {
    permission_denied: 'You do not have permission to use this command. ❖',
    owner_only: 'This command is for the owner only. 🪐',
    group_only: 'This command only works in groups. ✦',
    bot_not_admin: 'I need admin permission for that. Promote me first. ⚡',
    private_mode: 'The bot is running in private mode. Only the owner can use commands.',
    cooldown: 'Please wait {time} before using {command} again.',
    not_found: 'Command not found: {command}',
    success: 'Done. ✦',
    error: 'There was a problem processing that. Please try again. ✦',
  },

  es: {
    permission_denied: 'No tienes permisos para esto. ❖',
    owner_only: 'Este comando es solo para el propietario. 🪐',
    group_only: 'Este comando solo funciona en grupos. ✦',
    bot_not_admin: 'Necesito permisos de administrador. Hazme admin primero. ⚡',
    private_mode: 'El bot está en modo privado. Solo el propietario puede usar comandos.',
    cooldown: 'Espera {time} antes de usar {command} otra vez.',
    not_found: 'Comando no encontrado: {command}',
    success: 'Listo. ✦',
    error: 'Hubo un problema al procesar. Inténtalo de nuevo. ✦',
  },

  pt: {
    permission_denied: 'Você não tem permissão para isso. ❖',
    owner_only: 'Este comando é só para o dono. 🪐',
    group_only: 'Este comando só funciona em grupos. ✦',
    bot_not_admin: 'Preciso de permissão de admin. Me promova primeiro. ⚡',
    private_mode: 'O bot está em modo privado. Só o dono pode usar comandos.',
    cooldown: 'Espere {time} antes de usar {command} de novo.',
    not_found: 'Comando não encontrado: {command}',
    success: 'Pronto. ✦',
    error: 'Tive um problema ao processar. Tenta de novo. ✦',
  },
};

export const STRINGS = {
  en: {
    while_you_wait: strings.common.whileYouWait,
    lang_title: strings.language.title,
    lang_current: strings.language.current,
    lang_origin: strings.language.origin,
    lang_select: strings.language.select,
    lang_set: strings.language.set,
    lang_set_global: strings.language.setGlobal,
    lang_footer: strings.language.footer,
    dash_title: strings.dashboard.title,
    dash_subtitle: strings.dashboard.subtitle,
    dash_footer: strings.dashboard.footer,
    dash_sec_protection: strings.dashboard.protection,
    dash_sec_greetings: strings.dashboard.greetings,
    dash_sec_chat: strings.dashboard.chat,
    dash_enable: strings.dashboard.enable,
    dash_disable: strings.dashboard.disable,
    dash_language_row: strings.dashboard.languageRow,
    dash_lang_desc: strings.dashboard.languageDesc,
    dash_status: strings.dashboard.status,
  },
  id: {
    while_you_wait: 'While you wait, try:',
    lang_title: '🌐 LANGUAGE',
    lang_current: 'Current language: {current}',
    lang_origin: 'Detected from your number: {country} — automatically using {lang}. Choose another language below to change it.',
    lang_select: 'Choose a language below — replies in this chat will switch immediately.',
    lang_set: '✅ Language set to {lang} for this chat.',
    lang_set_global: '✅ Default language set to {lang}.',
    lang_footer: 'Applies to system replies, errors, and cooldowns',
    dash_title: '🛠️ GROUP DASHBOARD',
    dash_subtitle: 'One menu, every group feature. Current states below — tap to change.',
    dash_footer: 'Admins only • Changes apply instantly',
    dash_sec_protection: 'Protection',
    dash_sec_greetings: 'Greetings',
    dash_sec_chat: 'Chat',
    dash_enable: 'Enable',
    dash_disable: 'Disable',
    dash_language_row: '🌐 Chat Language',
    dash_lang_desc: 'Current: {current} — tap to change',
    dash_status: 'Features on: {on}/{total}',
  },
  es: {
    while_you_wait: 'Mientras esperas, prueba:',
    lang_title: '🌐 IDIOMA',
    lang_current: 'Idioma actual: {current}',
    lang_origin: 'Detectado por tu número: {country} — usando {lang} por defecto. Elige otro abajo y se queda.',
    lang_select: 'Elige un idioma — las respuestas de este chat cambian al instante.',
    lang_set: '✅ Idioma configurado en {lang} para este chat.',
    lang_set_global: '✅ Idioma predeterminado: {lang}.',
    lang_footer: 'Aplica a respuestas del sistema, errores y cooldowns',
    dash_title: '🛠️ PANEL DEL GRUPO',
    dash_subtitle: 'Un menú, todas las funciones del grupo. Toca una opción para cambiarla.',
    dash_footer: 'Solo admins • Los cambios aplican al instante',
    dash_sec_protection: 'Protección',
    dash_sec_greetings: 'Saludos',
    dash_sec_chat: 'Chat',
    dash_enable: 'Activar',
    dash_disable: 'Desactivar',
    dash_language_row: '🌐 Idioma del chat',
    dash_lang_desc: 'Actual: {current} — toca para cambiar',
    dash_status: 'Funciones activas: {on}/{total}',
  },
  pt: {
    while_you_wait: 'Enquanto espera, tente:',
    lang_title: '🌐 IDIOMA',
    lang_current: 'Idioma atual: {current}',
    lang_origin: 'Detectado pelo seu número: {country} — usando {lang} por padrão. Escolha outro abaixo e ele fica.',
    lang_select: 'Escolha um idioma — as respostas deste chat mudam na hora.',
    lang_set: '✅ Idioma definido como {lang} para este chat.',
    lang_set_global: '✅ Idioma padrão definido: {lang}.',
    lang_footer: 'Vale para respostas do sistema, erros e cooldowns',
    dash_title: '🛠️ PAINEL DO GRUPO',
    dash_subtitle: 'Um menu, todos os recursos do grupo. Toque para ativar ou desativar.',
    dash_footer: 'Só admins • Mudanças valem na hora',
    dash_sec_protection: 'Proteção',
    dash_sec_greetings: 'Saudações',
    dash_sec_chat: 'Conversa',
    dash_enable: 'Ativar',
    dash_disable: 'Desativar',
    dash_language_row: '🌐 Idioma do chat',
    dash_lang_desc: 'Atual: {current} — toque para mudar',
    dash_status: 'Recursos ativos: {on}/{total}',
  },
};

/**
 * Random response in the chat's language. Falls back to the English
 * nexora-messages.js pool, then to a safe default.
 */
const ARG_KEYS = { cooldown: ['command', 'time'], not_found: ['command', 'prefix'], exec_error: ['command', 'error'] };

export function getLocalizedResponse(category, lang, ...args) {
  const text = TRANSLATIONS[lang]?.[category];
  if (typeof text === 'string') {
    const keys = ARG_KEYS[category] || [];
    return fill(text, Object.fromEntries(keys.map((k, i) => [k, args[i] ?? ''])));
  }
  return getRandomResponse(category, ...args);
}

export function t(lang, key, vars = {}) {
  const text = STRINGS[lang]?.[key] ?? STRINGS.en[key];
  return typeof text === 'string' ? fill(text, vars) : key;
}

export default {
  LANGUAGES,
  STRINGS,
  normalizeLang,
  getChatLanguage,
  getLocalizedResponse,
  t,
};
