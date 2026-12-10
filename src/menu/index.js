import { menuManager } from './manager.js';
import { runWithFallback } from './fallback.js';
import { collectMenuData } from './collector.js';

// Import the retained menu types, aligned to IDs 1–7.
import zapoMenu from './types/zapoMenu.js';
import product from './types/product.js';
import commandDirectory from './types/commandDirectory.js';
import yonoMenu from './types/yonoMenu.js';
import menu2Menu from './types/menu2Menu.js';
import dashboardSelectMenu from './types/dashboardSelect.js';
import canvasvidMenu from './types/canvasvidMenu.js';

// Register in the requested menu order: 1 through 7.
menuManager.register(zapoMenu);
menuManager.register(product);
menuManager.register(commandDirectory);
menuManager.register(yonoMenu);
menuManager.register(menu2Menu);
menuManager.register(dashboardSelectMenu);
menuManager.register(canvasvidMenu);

/**
 * Compiles the statistics and renders the active menu (or custom specified menu style).
 *
 * @param {object} sock - WASocket active connection
 * @param {object} m - Serialized message trigger context
 * @param {string|number} [customKey] - Optional override style key/id
 */
export const showMenu = async (sock, m, customKey = null) => {
  const menuData = await collectMenuData(sock, m);

  const menu = customKey
    ? menuManager.getMenu(customKey)
    : menuManager.getActiveMenu();

  if (!menu) {
    return await m.reply.error(`Menu style *"${customKey}"* not found. Type \`${menuData.prefix}menulist\` to see valid options.`);
  }

  // Delegate rendering to the fallback engine — single message, no follow-ups
  await runWithFallback(menu.renderer, { sock, m, menuData });
};

export { menuManager, collectMenuData, runWithFallback };
export default showMenu;
