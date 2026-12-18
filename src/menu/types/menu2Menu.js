// Menu 5: adapter for the standalone .menu2 plugin (its copy lives there).
// Edit text here
const TEXT = { description: 'Header-image category picker menu from the standalone .menu2 command' };

export const menu2Menu = {
  id: 5,
  name: 'menu2',
  description: TEXT.description,
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    // Lazy import: registry must load without optional native image modules.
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
