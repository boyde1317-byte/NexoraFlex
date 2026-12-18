import { makeActionPlugin } from '../../lib/economy.js';
// Edit text here
const TEXT = {
  description: "Swing the pickaxe for ore and hidden gems.",
};

export default makeActionPlugin('mine', '⛏️', TEXT.description);
