/**
 * Menu 5 — the existing `.menu2` experience exposed as a selectable menu style.
 *
 * The original plugin remains available as `.menu2` / `.help2`; this adapter
 * lets the same renderer participate in `.setmenu` and `.menulist` without
 * confusing it with numeric menu 2.
 */
export const menu2Menu = {
  id: 5,
  name: 'menu2',
  description: 'Header-image category picker menu from the standalone .menu2 command',
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    // Keep the standalone plugin's image dependency lazy so `.menulist` and
    // the menu registry can load even when optional native image modules are
    // unavailable on the current host.
    const { default: menu2Plugin } = await import('../../plugins/general/menu2.js');
    const commands = new Map(
      Object.values(menuData.categories || {})
        .flat()
        .filter((command) => command?.name)
        .map((command) => [command.name, command])
    );
    return menu2Plugin.execute({
      m,
      sock,
      client: { commands },
    });
  },
};

export default menu2Menu;
