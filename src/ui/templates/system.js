import { toSmallcaps } from '../../lib/smallcaps.js';
import { asciiBuilder } from '../asciiBuilder.js';
import { strings } from '../../../config/strings.js';

// Edit text here
const TEXT = { platform: 'Node', engine: 'Baileys' };

export const systemTemplate = (systemData) => {
  const lines = [];

  lines.push(asciiBuilder.statRow(strings.system.uptime, systemData.uptime || '0m', '\u23F1'));
  lines.push(asciiBuilder.statRow(strings.system.ram, systemData.ram || '0MB', '\uFEB3'));
  lines.push(asciiBuilder.statRow(strings.system.platform, systemData.platform || TEXT.platform, '\u2699'));
  lines.push(asciiBuilder.statRow(strings.system.speed, systemData.ping || '0ms', '\u26A1'));

  const pingMs = parseInt(systemData.ping) || 120;
  const healthPercent = Math.max(10, Math.min(100, 100 - Math.floor(pingMs / 5)));
  lines.push('');
  lines.push(asciiBuilder.progressBar(healthPercent, 14, strings.system.health));

  lines.push('');
  const status = (healthPercent > 70 ? strings.system.optimal : healthPercent > 40 ? strings.system.stable : strings.system.degraded).toUpperCase();
  lines.push(asciiBuilder.badge(strings.system.status, status));
  lines.push(asciiBuilder.badge(strings.system.engine, systemData.engine || TEXT.engine));

  return asciiBuilder.panel(strings.system.title, lines, { accent: '\u2706' });
};

export default systemTemplate;
