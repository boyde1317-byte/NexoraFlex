import { sendRealLocationCard } from '../../lib/richMap.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Pin any place on a live map card.',
  usage: 'Usage: `{prefix}locate <place>`\n\nExamples:\n• `{prefix}locate Accra Mall`\n• `{prefix}locate Eiffel Tower, Paris`\n• `{prefix}locate Kotoka International Airport`',
  footer: '{botName} • Locate',
  notFound: 'Nothing on the map for "{query}". Try a more specific or common name.',
  details: '📍 *{name}*\n{address}\n\nCoordinates: *{lat}, {lon}*',
  copyCoordinates: '📋 Copy Coordinates',
  openMap: '🗺️ Open in OSM',
  fallback: '📍 *{name}*\n{address}\n\nCoordinates: {lat}, {lon}\nMap: {mapUrl}',
  action: 'Locate',
};

const NOMINATIM_UA = 'NEXORA-MD/1.0 (WhatsApp bot; github.com/boyde1317-byte)';

// Shared geocoder (also used by weather.js); returns the top hit or null.
export async function geocodeFrom(query) {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=jsonv2&limit=1`;
  // Nominatim throttles at 1 req/s — retry once on 403/429 after a pause
  const attempt = () => fetch(url, {
    headers: { 'User-Agent': NOMINATIM_UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  let res = await attempt();
  if (res.status === 403 || res.status === 429) {
    await new Promise(r => setTimeout(r, 2000));
    res = await attempt();
  }
  if (!res.ok) throw new Error(`geocoder returned ${res.status}`);
  const rows = await res.json();
  return Array.isArray(rows) ? rows[0] || null : null;
}

export default {
  name: 'locate',
  aliases: ['map', 'where'],
  category: 'general',
  description: TEXT.description,
  cooldown: 8000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const query = args.join(' ').trim();

    if (!query) {
      return await m.reply.info(fill(TEXT.usage, { prefix: p }), fill(TEXT.footer, { botName: brand.name }));
    }

    try {
      const hit = await geocodeFrom(query);
      if (!hit) {
        return await m.reply.warn(fill(TEXT.notFound, { query }));
      }

      const lat = Number(hit.lat);
      const lon = Number(hit.lon);
      const name = (hit.name && hit.name.trim()) || query;
      const shortAddr = String(hit.display_name || '').split(',').slice(0, 3).join(',').trim();

      const sent = await sendRealLocationCard(sock, m.from, m, {
        name,
        address: shortAddr,
        latitude: lat,
        longitude: lon,
      });

      const details = fill(TEXT.details, { name, address: hit.display_name, lat: lat.toFixed(5), lon: lon.toFixed(5) });

      if (sent) {
        const { mixedCard } = await import('../../lib/interactiveKit.js');
        await mixedCard(sock, m.from, {
          text: details,
          footer: fill(TEXT.footer, { botName: brand.name }),
        }, [
          { kind: 'copy', label: TEXT.copyCoordinates, value: `${lat.toFixed(5)}, ${lon.toFixed(5)}` },
          { kind: 'url', label: TEXT.openMap, url: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`, useWebview: true },
        ], { quoted: m });
        return;
      }

      await m.reply.info(
        fill(TEXT.fallback, {
          name, address: hit.display_name, lat: lat.toFixed(5), lon: lon.toFixed(5),
          mapUrl: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`,
        }),
        fill(TEXT.footer, { botName: brand.name })
      );
    } catch (err) {
      await m.reply.error(fill(strings.common.failedAction, { action: TEXT.action, error: err.message }));
    }
  },
};
