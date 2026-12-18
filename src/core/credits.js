import brand from '../../config/brand.js';
import { toSmallcaps } from '../lib/smallcaps.js';
import { toFancy } from '../lib/fancyFonts.js';
import { strings } from '../../config/strings.js';

export const credits = {
  getCreator() {
    return brand.creator;
  },

  getProject() {
    return brand.name;
  },

  getVersion() {
    return brand.version;
  },

  getSignature() {
    return brand.signature;
  },

  getFullCredits() {
    // Slim box, styled brand name, script creator/signature.
    const name = brand.display?.name || brand.name;
    return [
      `╭─「 ${name} 」`,
      `│`,
      `│ ${toSmallcaps(strings.credits.developer)}:`,
      `│ ${toFancy('script', brand.creator)}`,
      `│`,
      `│ ${toSmallcaps(strings.credits.framework)}:`,
      `│ ${name}`,
      `│`,
      `│ ${toSmallcaps(strings.credits.version)}:`,
      `│ ${brand.version}`,
      `│`,
      `│ ༒ ${toFancy('script', brand.signature)} ༒`,
      `╰────────────────────────╯`
    ].join('\n');
  }
};

export const getCreator = () => credits.getCreator();
export const getProject = () => credits.getProject();
export const getVersion = () => credits.getVersion();
export const getSignature = () => credits.getSignature();
export const getFullCredits = () => credits.getFullCredits();

export default credits;
