import { baileysBridge } from '../../core/baileysBridge.js';
import { sendCreditsRich } from '../../lib/vipSurfaces.js';
import { capabilities } from '../../core/capabilities.js';
import { buildNavigationButton } from '../../menu/buttonKit.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { buildBrandContactQuote } from '../../lib/brandContact.js';
import { sendBrandSheet } from '../../lib/brandSheet.js';
import credits from '../../core/credits.js';
import brand from '../../../config/brand.js';
import owner from '../../../config/owner.js';
import { config } from '../../../config/index.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Shows bot developer, framework, and version credits.',
  founderLine: '{name} — Founder & Developer',
  body: '» *{botName} Credits*\n  › 💻 {developer}\n  › 🏗️ {project} · v{version}\n\n_Tap the button for the full credits sheet._',
  newsletterName: '{botName} Updates',
  madeWith: 'Made with ♥️ By {developer}',
  byLine: 'By {developer}',
  contactButton: '💬 Contact Dev',
  aboutButton: 'ℹ️ About',
  subtitle: 'The people behind the bot',
  headings: {
    developedBy: 'Developed By', founder: 'Founder',
    signature: 'Signature', source: 'Source',
  },
};

export default {
  name:        'credits',
  aliases:     ['credit', 'dev'],
  category:    'general',
  description: TEXT.description,
  cooldown:    5000,

  execute: async ({ sock, m }) => {
    const p = config.prefix[0] || '.';
    const d = brand.display || {};
    const devName   = d.creator || credits.getCreator();
    const phone     = (owner.ownerNumber || '').replace(/[^0-9]/g, '');
    const sourceUrl = 'https://github.com/boyde1317-byte/NexoraFlex';

    const sections = [
      { heading: TEXT.headings.developedBy, lines: [devName] },
      { heading: TEXT.headings.founder, lines: [fill(TEXT.founderLine, { name: owner.ownerName })] },
      { heading: strings.credits.framework, lines: [d.name || credits.getProject()] },
      { heading: strings.credits.version, lines: [`v${credits.getVersion()}`] },
      { heading: TEXT.headings.signature, lines: [d.signature || credits.getSignature()] },
      { heading: TEXT.headings.source, lines: [sourceUrl] },
    ];

    const bodyText = fill(TEXT.body, {
      botName: d.name || brand.name, developer: devName,
      project: d.name || credits.getProject(), version: credits.getVersion(),
    });

    const footerText = fill(strings.credits.footer, { botName: d.name || brand.name, creator: devName });

    try {
      await sendBrandSheet(sock, m.from, {
        title: d.name || brand.name,
        body: bodyText,
        footer: footerText,
        sections,
        cta: 'credits',
        websiteUrl: sourceUrl,
        phone,
        quoted: m,
        startChat: true,
      });
      return;
    } catch (err) {
      console.warn('[credits] brand sheet failed, using the VIP card:', err.message);
    }

    const contextInfo = await buildEnrichedContextInfo({
      newsletterName: fill(TEXT.newsletterName, { botName: brand.name }),
      caption: d.tagline || d.description || brand.tagline || brand.description || fill(TEXT.madeWith, { developer: devName }),
      adTitle:        d.name || brand.name,
      adBody: d.tagline || fill(TEXT.byLine, { developer: devName }),
      sourceUrl,
    });

    const contactQuote = buildBrandContactQuote();
    const contactContext = {
      ...contextInfo,
      stanzaId:      contactQuote.key.id,
      participant:   contactQuote.key.participant,
      remoteJid:     contactQuote.key.remoteJid,
      quotedMessage: contactQuote.message,
    };

    const buttons = [
      { displayText: TEXT.contactButton, id: `${p}owner`, type: 1 },
      { displayText: TEXT.aboutButton, id: `${p}about`, type: 1 },
      buildNavigationButton(p),
    ];

    try {
      await sendCreditsRich(sock, m.from, {
        markdown: credits.getFullCredits(),
        title: d.name || brand.name,
        subtitle: d.tagline || TEXT.subtitle,
        quoted: m,
      });
      return;
    } catch (err) {
      console.warn('[credits] VIP card failed, using the button card:', err.message);
    }

    if (capabilities.nativeFlow) {
      try {
        return await baileysBridge.sendButtonsCard(sock, m.from, {
          body:       bodyText,
          footer:     footerText,
          title:      d.name || brand.name,
          subtitle:   `v${brand.version}`,
          buttons,
          contextInfo: contactContext,
        }, { quoted: m });
      } catch (err) {
        console.warn('[credits] Tier 1 (buttonKit) failed:', err.message);
      }
    }

    return await sock.sendMessage(m.from, {
      text:         credits.getFullCredits(),
      contextInfo:  contactContext,
    }, { quoted: m });
  },
};
