import { makeActionPlugin } from '../../lib/rpgPluginFactory.js';
// Edit text here
const TEXT = {
  description: "Swing the pickaxe for ore and hidden gems.",
};

export default makeActionPlugin('mine', '⛏️', TEXT.description);
