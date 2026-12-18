import { makeActionPlugin } from '../../lib/economy.js';
// Edit text here
const TEXT = {
  description: "Cast a line and see what bites.",
};

export default makeActionPlugin('fish', '🎣', TEXT.description);
