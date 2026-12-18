import { selectMenu, actionCardWithAd } from '../../lib/interactiveKit.js';
import { LANGUAGES, normalizeLang, getChatLanguage, getLocalizedResponse, t } from '../../lib/i18n.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { setSetting } from '../../lib/settingsService.js';
import { detectLocale, countryLabel } from '../../lib/countryLanguage.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Set the chat language. Admins in groups, owner in DMs. Usage: .language <en|id|es|pt> or .language to pick from a list.',
  footer: '{botName} • Language',
  title: '🌐 LANGUAGE CHANGED',
  body: 'Chat language: {language}',
  body2: 'Your replies: {language}',
  label: '🌐 Change Again',
  title2: '🌐 DEFAULT LANGUAGE',
  body3: 'Bot-wide default: {language}',
  rowDescription: 'Currently active',
  rowDescription2: 'Switch this chat to {name}',
  dashboard: 'Dashboard',
  groupDashboard: 'Group Dashboard',
};

export default {
  name: 'language',
  aliases: ['lang', 'idioma', 'setlang'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { groupOnly: false, admin: true },
  execute: async ({ m, sock, args, db, prefix, isGroup, isOwner, config }) => {
    const p = prefix || '.';
    const lang = getChatLanguage({ db, from: m.from, isGroup, config });
    const currentName = `${LANGUAGES[lang]?.flag || ''} ${LANGUAGES[lang]?.name || lang}`.trim();

    const apply = async (code, { viaPicker }) => {
      if (isGroup) {
        db.setGroup(m.from, { language: code });
        return await actionCardWithAd(sock, m.from, {
          text: `${t(code, 'lang_set', { lang: `${LANGUAGES[code].flag} ${LANGUAGES[code].name}` })}`,
          footer: fill(TEXT.footer, { botName: brand.name }),
        }, [
          { label: `🛠️ ${viaPicker ? TEXT.dashboard : TEXT.groupDashboard}`, cmd: `${p}dashboard` },
          { label: `🌐 ${LANGUAGES[code].name}`, cmd: `${p}language` },
        ], {
          title: TEXT.title,
          body: fill(TEXT.body, { language: LANGUAGES[code].name }),
          thumbnail: await getBrandThumbnail(),
        }, { quoted: m });
      }
      // DM → the person's own language. The owner additionally sets the
      // bot-wide default, which is only what an undetected number falls back to.
      if (!isOwner) {
        db.setUser(m.sender || m.from, { language: code, languageSource: 'user' });
        return await actionCardWithAd(sock, m.from, {
          text: `${t(code, 'lang_set', { lang: `${LANGUAGES[code].flag} ${LANGUAGES[code].name}` })}`,
          footer: fill(TEXT.footer, { botName: brand.name }),
        }, [
          { label: `🌐 ${LANGUAGES[code].name}`, cmd: `${p}language` },
        ], {
          title: TEXT.title,
          body: fill(TEXT.body2, { language: LANGUAGES[code].name }),
          thumbnail: await getBrandThumbnail(),
        }, { quoted: m });
      }
      const res = setSetting('language', code, { db, config });
      if (!res.ok) return await m.reply.error(res.error);
      return await actionCardWithAd(sock, m.from, {
        text: `${t(code, 'lang_set_global', { lang: `${LANGUAGES[code].flag} ${LANGUAGES[code].name}` })}`,
        footer: fill(TEXT.footer, { botName: brand.name }),
      }, [
        { label: TEXT.label, cmd: `${p}language` },
      ], {
        title: TEXT.title2,
        body: fill(TEXT.body3, { language: LANGUAGES[code].name }),
        thumbnail: await getBrandThumbnail(),
      }, { quoted: m });
    };

    // Direct argument: .language id
    const argCode = normalizeLang(args?.[0]);
    if (argCode) return await apply(argCode, { viaPicker: false });

    // Where the default came from matters more than the code: "your number
    // says Indonesia" is the reason a +62 user opens in Indonesian.
    const detected = detectLocale(isGroup ? m.sender || '' : m.from);
    const origin = detected.known
      ? `${countryLabel(detected.country).flag} ${countryLabel(detected.country).name} (+${detected.callingCode})`
      : null;
    const originLine = origin && !isGroup
      ? `\n\n_${t(lang, 'lang_origin', { country: origin, lang: LANGUAGES[detected.language]?.name || 'English' })}_`
      : '';

    // Picker: single_select with every supported language
    return await selectMenu(sock, m.from, {
      text: `${t(lang, 'lang_title')}\n\n${t(lang, 'lang_current', { current: `*${currentName}*` })}${originLine}\n\n${t(lang, 'lang_select')}`,
      footer: t(lang, 'lang_footer'),
    }, t(lang, 'lang_title'), [
      {
        title: t(lang, 'dash_sec_chat'),
        rows: Object.entries(LANGUAGES).map(([code, l]) => ({
          id: `${p}language ${code}`,
          title: `${l.flag} ${l.name}${code === lang ? ' ✓' : ''}`,
          description: code === lang
            ? TEXT.rowDescription
            : fill(TEXT.rowDescription2, { name: l.name }),
        })),
      },
    ]);
  },
};
