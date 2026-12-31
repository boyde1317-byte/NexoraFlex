import { menuTemplate } from '../ui/templates/menu.js';
import { asciiBuilder } from '../ui/asciiBuilder.js';
import { strings } from '../../config/strings.js';

// Edit text here
const TEXT = {
  lateNight: 'Still up?',
  greeting: 'Greeting',
  compactMenu: 'Compact menu',
};

export const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 5)  return `${TEXT.lateNight} 🌙`;
  if (hour < 12) return `${strings.menu.greetingMorning} 🌅`;
  if (hour < 17) return `${strings.menu.greetingAfternoon} ☀️`;
  if (hour < 21) return `${strings.menu.greetingEvening} 🌃`;
  return `${strings.menu.greetingNight} 🌙`;
};

export const divider = '──────────────────';

export const buildTextMenu = (menuData) => menuTemplate(menuData).text;
export const buildTextMenuParts = (menuData) => menuTemplate(menuData);

export const buildCompactMenu = (menuData) => {
  const lines = [];
  lines.push(`${TEXT.greeting}: ${getGreeting()}`);
  lines.push(`${strings.menu.commands}: ${menuData.totalCommands} | ${strings.menu.users}: ${menuData.users}`);
  
  const categories = Object.keys(menuData.categories).sort();
  for (const cat of categories) {
    const list = menuData.categories[cat].map(c => c.name).join(', ');
    lines.push(`• ${cat.toUpperCase()}: ${list}`);
  }

  return asciiBuilder.box(menuData.botName || TEXT.compactMenu.toUpperCase(), lines);
};

export default {
  getGreeting,
  divider,
  buildTextMenu,
  buildCompactMenu
};
