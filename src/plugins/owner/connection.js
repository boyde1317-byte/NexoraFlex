import { connectionMonitor } from '../../core/connectionMonitor.js';
import { formatUptime } from '../../lib/utils.js';
import { sendInfoCard } from '../../lib/infoCard.js';
import { config } from '../../../config/index.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Shows WhatsApp connection health, metrics, and reconnect diagnostics.",
  connectionHealthStateIcon: `📡 *Connection Health*
{stateIcon} {state} │ Uptime: {uptimeStr}
Latency: {latency}ms`,
  messageMetricsReceivedMessages: `*»* *MESSAGE METRICS*
  › *Received:* {messagesReceived}
  › *Sent:* {messagesSent}
  › *Commands:* {commandsExecuted}
  › *Errors:* {errorsCaught}
  › *Reconnects:* {reconnects}
  › *Group Events:* {groupEvents}

*»* *LAST ACTIVITY*
  › *Last In:* {lastIncomingAge}
  › *Last Out:* {lastOutgoingAge}
  › *Total Msg:* {totalMessages}
  › *Total Err:* {totalErrors}`,
  reconnectHistory: `

*»* *RECONNECT HISTORY*`,
  iconAttemptTimeDur: `
  {icon} #{attempt} │ {time} │ {dur} │ {reason}`,
  stateTransitions: `

*»* *STATE TRANSITIONS*`,
  stateFromTimeValue: `
  {state} {from} → {to} │ {time}{value}`,
  stateIconState: "{stateIcon} {state}",
  reconnect: "🔁 Reconnect",
  menu: "☰ Menu",
};

export default {
  name:        'connection',
  aliases:     ['health', 'conn'],
  category:    'owner',
  description: TEXT.description,
  cooldown:    3000,
  permissions:  { owner: true },

  execute: async ({ sock, m }) => {
    const p = config.prefix[0] || '.';
    const health    = connectionMonitor.getHealth();
    const metrics   = connectionMonitor.getMetrics();
    const history   = connectionMonitor.getStateHistory();
    const reconnects = connectionMonitor.getReconnectHistory();

    const stateEmoji = {
      connected:    '\u{1F7E2}',
      connecting:   '\u{1F7E1}',
      reconnecting: '\u{1F7E1}',
      disconnected: '\u{1F534}',
      error:        '\u{1F534}',
      logged_out:   '\u{1F6AB}',
    };
    const stateIcon = stateEmoji[health.state] || '\u2754';
    const uptimeStr = health.uptime > 0 ? formatUptime(health.uptime / 1000) : 'N/A';

    const fmtAge = (ms) => {
      if (ms === null || ms === undefined) return 'N/A';
      if (ms < 60000)   return `${Math.round(ms / 1000)}s ago`;
      if (ms < 3600000) return `${Math.round(ms / 60000)}m ago`;
      return `${Math.round(ms / 3600000)}h ago`;
    };

    const bodyText =
      fill(TEXT.connectionHealthStateIcon, { stateIcon: stateIcon, state: health.state || 'unknown', uptimeStr: uptimeStr, latency: connectionMonitor.heartbeat.getLatency() });

    let footerText =
      fill(TEXT.messageMetricsReceivedMessages, { messagesReceived: metrics.messagesReceived, messagesSent: metrics.messagesSent, commandsExecuted: metrics.commandsExecuted, errorsCaught: metrics.errorsCaught, reconnects: metrics.reconnects, groupEvents: metrics.groupEvents, lastIncomingAge: fmtAge(health.lastIncomingAge), lastOutgoingAge: fmtAge(health.lastOutgoingAge), totalMessages: health.totalMessages, totalErrors: health.totalErrors });

    const recentReconnects = reconnects.slice(-5).reverse();
    if (recentReconnects.length > 0) {
      footerText += TEXT.reconnectHistory;
      for (const r of recentReconnects) {
        const time = new Date(r.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        const dur  = r.duration ? `${(r.duration / 1000).toFixed(1)}s` : '...';
        const icon = r.status === 'success' ? '\u2705' : r.status === 'failed' ? '\u274C' : '\u23F3';
        footerText += fill(TEXT.iconAttemptTimeDur, { icon: icon, attempt: r.attempt, time: time, dur: dur, reason: r.reason });
      }
    }

    const recentStates = history.slice(-5).reverse();
    if (recentStates.length > 0) {
      footerText += TEXT.stateTransitions;
      for (const s of recentStates) {
        const time = new Date(s.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        footerText += fill(TEXT.stateFromTimeValue, { state: stateEmoji[s.state] || '\u2754', from: s.from, to: s.to, time: time, value: s.reason ? ` \u2502 ${s.reason}` : '' });
      }
    }

    return await sendInfoCard(sock, m.from, {
      body:     bodyText,
      footer:   footerText,
      subtitle: fill(TEXT.stateIconState, { stateIcon: stateIcon, state: health.state || 'unknown' }),
      buttons:  [
        { displayText: TEXT.reconnect, id: `${p}restart`, type: 1 },
        { displayText: TEXT.menu,          id: `${p}menu`,    type: 1 },
      ],
      prefix:   p,
    }, { quoted: m });
  },
};
