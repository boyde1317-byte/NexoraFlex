import { selectMenu, actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Toggle automatic rejection of incoming calls to the bot.",
  antiCallCurrentStatus: `📵 *ANTI-CALL*

Current status: *{status}*

Select an action from the list below:`,
  autoRejectsEveryIncoming: "Auto-rejects every incoming voice/video call",
  antiCallSettingsStatus: "⚙️ Anti-Call Settings ({status})",
  callControl: "Call Control",
  enableAntiCall: "✅ Enable Anti-Call",
  autoRejectEveryIncoming: "Auto-reject every incoming call",
  disableAntiCall: "❌ Disable Anti-Call",
  allowCallsThroughNormally: "Allow calls through normally",
  checkStatus: "📊 Check Status",
  showCurrentSetting: "Show current setting",
  relatedSettings: "Related Settings",
  privateMode: "🔒 Private Mode",
  ownerOnlyCommandMode: "Owner-only command mode",
  publicMode: "🌐 Public Mode",
  everyoneCanUseCommands: "Everyone can use commands",
  antiCallStatusAnti: `📵 *ANTI-CALL STATUS*

Anti-call is currently *{status}*.`,
  incomingCallsAreBeing: "Incoming calls are being rejected automatically.",
  callsRingThroughNormally: "Calls ring through normally.",
  disableNow: "Disable Now",
  enableNow: "Enable Now",
  antiCallEnabledIncoming: `📵 *Anti-call ENABLED*

Incoming calls will be rejected automatically.`,
  antiCallDisabledCalls: `📵 *Anti-call DISABLED*

Calls will ring through normally.`,
  settingSaved: "Setting saved",
  disableAgain: "❌ Disable Again",
  reEnable: "✅ Re-enable",
};

export default {
  name: 'anticall',
  aliases: ['blockcalls'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p = prefix || '.';
    const settings = db.getSettings();
    const sub      = args[0]?.toLowerCase();

    if (!sub || !['on', 'off', 'status'].includes(sub)) {
      const status = settings.anticall ? '✅ ON' : '❌ OFF';
      return await selectMenu(sock, m.from, {
        text:   fill(TEXT.antiCallCurrentStatus, { status: status }),
        footer: TEXT.autoRejectsEveryIncoming,
      }, fill(TEXT.antiCallSettingsStatus, { status: status }), [
        { title: TEXT.callControl, rows: [
          { id: `${p}anticall on`,     title: TEXT.enableAntiCall,  description: TEXT.autoRejectEveryIncoming },
          { id: `${p}anticall off`,    title: TEXT.disableAntiCall, description: TEXT.allowCallsThroughNormally },
          { id: `${p}anticall status`, title: TEXT.checkStatus,      description: TEXT.showCurrentSetting },
        ]},
        { title: TEXT.relatedSettings, rows: [
          { id: `${p}self`,   title: TEXT.privateMode, description: TEXT.ownerOnlyCommandMode },
          { id: `${p}public`, title: TEXT.publicMode,  description: TEXT.everyoneCanUseCommands },
        ]},
      ], [], { quoted: m });
    }

    if (sub === 'status') {
      const enabled = settings.anticall;
      const status  = enabled ? '✅ Enabled' : '❌ Disabled';
      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.antiCallStatusAnti, { status: status }),
        footer: enabled ? TEXT.incomingCallsAreBeing : TEXT.callsRingThroughNormally,
      }, [
        { label: enabled ? TEXT.disableNow : TEXT.enableNow, cmd: `${p}anticall ${enabled ? 'off' : 'on'}` },
        { label: TEXT.privateMode, cmd: `${p}self` },
        { label: TEXT.publicMode,  cmd: `${p}public` },
      ], {
        title: 'ANTI-CALL',
        body:  status,
        thumbnailUrl,
        originalImageUrl: thumbnailUrl,
        renderLargerThumbnail: true,
      }, { quoted: m });
    }

    const enable = sub === 'on';
    db.setSessionSettings(sock, { anticall: enable });

    const resultText = enable
      ? TEXT.antiCallEnabledIncoming
      : TEXT.antiCallDisabledCalls;

    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   resultText,
      footer: TEXT.settingSaved,
    }, [
      { label: enable ? TEXT.disableAgain : TEXT.reEnable, cmd: `${p}anticall ${enable ? 'off' : 'on'}` },
      { label: TEXT.privateMode, cmd: `${p}self` },
      { label: TEXT.publicMode,  cmd: `${p}public` },
    ], {
      title: 'ANTI-CALL',
      body:  'Setting saved',
      thumbnailUrl,
        originalImageUrl: thumbnailUrl,
        renderLargerThumbnail: true,
    }, { quoted: m });
  },
};
