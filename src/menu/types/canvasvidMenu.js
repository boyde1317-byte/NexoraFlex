/**
 * Menu 7 — animated glassmorphism canvas video menu.
 *
 * The renderer reuses the standalone canvasvid command so the visual design,
 * asset handling, and cleanup behavior stay in one place. It intentionally
 * sends one video message instead of a second text follow-up.
 */
import canvasvid from '../../plugins/general/canvasvid.js';

const canvasvidMenu = {
  id: 7,
  name: 'canvasGlassVideo',
  description: 'Animated glassmorphism anime menu video',
  supportedMessages: ['videoMessage'],

  renderer: async ({ sock, m, menuData }) => {
    await canvasvid.execute({
      sock,
      m,
      jid: m.from,
      body: '.canvasvid',
      args: [],
      prefix: menuData.prefix || '.',
      config: {
        prefix: [menuData.prefix || '.'],
        botName: menuData.botName,
        namaBot: menuData.botName,
      },
      isOwner: false,
      menuMode: true,
      menuData,
    });
  },
};

export default canvasvidMenu;
