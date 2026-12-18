import { buildTextMenu } from './formatter.js';
import { imageManager } from '../images/imageManager.js';
import { menuManager } from './manager.js';
import { buildMenuBanner } from '../lib/waUtils.js';

// Edit text here
const TEXT = {
  notice: 'Notice: the menu layout hit an error, so here is the plain text menu.',
};

// A crashed renderer degrades to the text menu instead of silence.
export const runWithFallback = async (renderFn, { sock, m, menuData }) => {
  try {
    await renderFn({ sock, m, menuData });
  } catch (err) {
    console.error(`[MENU ENGINE] Render failed, deploying fallback:`, err.message || err);
    
    try {
      const fallbackText = buildTextMenu(menuData);
      const notice = `⚠️ *${TEXT.notice}*\n\n${fallbackText}`;

      let visual = {};
      try {
        const activeId = menuManager.getActiveMenu()?.id || 1;
        const imgData  = await imageManager.getMenuImage(activeId);
        visual = buildMenuBanner({
          imgData,
          botName: menuData.botName,
          totalCommands: menuData.totalCommands,
          quoted: m,
        });
      } catch (vErr) {
        console.warn('[MENU ENGINE] Could not build banner for fallback, sending bare text:', vErr.message);
      }

      await sock.sendMessage(m.from, {
        text: notice,
        ...(visual.contextInfo || {}),
      }, { quoted: visual.quoted || m });
    } catch (fallbackErr) {
      console.error(`[CRITICAL] Menu fallback channel crashed:`, fallbackErr);
    }
  }
};

export default runWithFallback;
