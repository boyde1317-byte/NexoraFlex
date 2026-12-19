import { menuManager } from './manager.js';
import { runWithFallback } from './fallback.js';
import { collectMenuData } from './collector.js';
import { mediaManager } from '../media/mediaManager.js';
import { strings, fill } from '../../config/strings.js';

import zapoMenu from './types/zapoMenu.js';
import product from './types/product.js';
import commandDirectory from './types/commandDirectory.js';
import yonoMenu from './types/yonoMenu.js';
import menu2Menu from './types/menu2Menu.js';
import dashboardSelectMenu from './types/dashboardSelect.js';
import canvasvidMenu from './types/canvasvidMenu.js';
import a2uiWidgetMenu from './types/a2uiWidgetMenu.js';
import primeMenu from './types/primeMenu.js';

// Registered styles 1-9, in order.
menuManager.register(zapoMenu);
menuManager.register(product);
menuManager.register(commandDirectory);
menuManager.register(yonoMenu);
menuManager.register(menu2Menu);
menuManager.register(dashboardSelectMenu);
menuManager.register(canvasvidMenu);
menuManager.register(a2uiWidgetMenu);
menuManager.register(primeMenu);

export const showMenu = async (sock, m, customKey = null) => {
  const menuData = await collectMenuData(sock, m);

  const menu = customKey
    ? menuManager.getMenu(customKey)
    : menuManager.getActiveMenu();

  if (!menu) {
    return await m.reply.error(fill(strings.menu.menuNotFound, { style: customKey, prefix: menuData.prefix }));
  }

  // Menu first, audio after, so the menu stays the primary response.
  await runWithFallback(menu.renderer, { sock, m, menuData });
  await mediaManager.sendMenuAudio(sock, m.from);
};

export { menuManager, collectMenuData, runWithFallback };
export default showMenu;
