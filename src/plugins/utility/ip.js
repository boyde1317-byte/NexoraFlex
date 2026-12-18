import { withReactionStatus, replyTable, getBrandThumbnail } from '../../lib/cosmetics.js';
import { mixedCard, actionCardWithAd } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Looks up info for an IP address or domain. Use `.ip` alone to check your own public IP.',
  error: 'IP lookup service returned {status}.',
  failed: 'Lookup failed — invalid IP or domain.',
  message: 'IP',
  message2: 'Type',
  message3: 'Continent',
  message4: 'Country',
  message5: 'Region',
  message6: 'City',
  message7: 'Postal',
  message8: 'Latitude',
  message9: 'Longitude',
  message10: 'Timezone',
  message11: 'UTC Offset',
  message12: 'AS{value}',
  message13: 'Org',
  message14: '⚠️ Yes',
  message15: '✅ No',
  message16: 'Tor',
  text: '🌐 *IP INFO — {ip}*\n\n{rows}',
  footer: '📍 Tap thumbnail for Maps',
  label: '🔍 Lookup Another',
  caption: '🌐 IP INFO — {ip}',
  footer2: 'Maps: {mapsUrl}',
};

const IP_RE   = /^(\d{1,3}\.){3}\d{1,3}$/;
const HOST_RE = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z]{2,})+$/;

export default {
  name: 'ip',
  aliases: ['ipinfo', 'iplookup', 'geoip', 'myip'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const input = args[0]?.trim().replace(/^https?:\/\//i, '').split('/')[0];
    const target = (input && (IP_RE.test(input) || HOST_RE.test(input))) ? input : '';
    const p = prefix || '.';

    await withReactionStatus(m, async () => {
      const endpoint = target ? `https://ipwho.is/${target}` : 'https://ipwho.is/';
      const res = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(fill(TEXT.error, { status: res.status }));
      const d = await res.json();

      if (!d.success) throw new Error(d.message ?? TEXT.failed);

      const rows = [
        [TEXT.message,          d.ip],
        [TEXT.message2,        d.type ?? 'N/A'],
        [TEXT.message3,   d.continent ?? 'N/A'],
        [TEXT.message4,     `${d.flag?.emoji ?? ''} ${d.country ?? 'N/A'} (${d.country_code ?? ''})`],
        [TEXT.message5,      d.region ?? 'N/A'],
        [TEXT.message6,        d.city ?? 'N/A'],
        [TEXT.message7,      d.postal ?? 'N/A'],
        [TEXT.message8,    String(d.latitude ?? 'N/A')],
        [TEXT.message9,   String(d.longitude ?? 'N/A')],
        [TEXT.message10,    d.timezone?.id ?? 'N/A'],
        [TEXT.message11,  d.timezone?.utc ?? 'N/A'],
        ['ISP',         (d.connection?.isp ?? d.org ?? 'N/A').slice(0, 40)],
        ['ASN',         d.connection?.asn ? fill(TEXT.message12, { value: d.connection.asn }) : 'N/A'],
        [TEXT.message13,         (d.connection?.org ?? 'N/A').slice(0, 40)],
        ['VPN/Proxy',   d.security?.vpn  ? TEXT.message14 : TEXT.message15],
        [TEXT.message16,         d.security?.tor  ? TEXT.message14 : TEXT.message15],
      ].filter(([, v]) => v !== 'N/A' && v !== '');

      const mapsUrl = `https://maps.google.com/?q=${d.latitude},${d.longitude}`;
      const thumbnailUrl = await getBrandThumbnail();
      try {
        await actionCardWithAd(sock, m.from, {
          text:   fill(TEXT.text, { ip: d.ip, rows: rows.map(([k, v]) => `${k}: ${v}`).join('\n') }),
          footer: TEXT.footer,
        }, [
          { label: TEXT.label, cmd: `${p}ip` },
        ], {
          title:    `🌐 ${d.ip}`,
          body:     `${d.flag?.emoji ?? ''} ${d.country ?? ''} • ${d.city ?? ''}`,
          sourceUrl: mapsUrl,
          thumbnailUrl,
          originalImageUrl: thumbnailUrl,
          renderLargerThumbnail: true,
        }, { quoted: m });
      } catch (_) {
        await replyTable(m, sock, {
          caption: fill(TEXT.caption, { ip: d.ip }),
          rows,
          footer: fill(TEXT.footer2, { mapsUrl }),
        });
      }
    });
  }
};
