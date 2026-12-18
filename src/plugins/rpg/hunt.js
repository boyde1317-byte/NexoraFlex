import { makeActionPlugin } from '../../lib/rpgPluginFactory.js';
// Edit text here
const TEXT = {
  description: "Head into the bush for meat and rare finds.",
};

export default makeActionPlugin('hunt', '🏹', TEXT.description);
