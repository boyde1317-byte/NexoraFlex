import { richTableCard, mixedCard } from '../../lib/interactiveKit.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { sendRealLocationCard } from '../../lib/richMap.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Air quality map + pollutant table for a city.',
  unknown: 'Unknown',
  good: 'Good',
  airQualityIsSatisfactory: 'Air quality is satisfactory — enjoy your day outside.',
  moderate: 'Moderate',
  acceptableButUnusuallySensitive: 'Acceptable, but unusually sensitive people should watch for symptoms.',
  unhealthyForSensitive: 'Unhealthy for Sensitive Groups',
  sensitiveGroupsChildrenElderly: 'Sensitive groups (children, elderly, asthma) should limit long outdoor exertion.',
  unhealthy: 'Unhealthy',
  everyoneShouldLimitProlonged: 'Everyone should limit prolonged outdoor exertion today.',
  veryUnhealthy: 'Very Unhealthy',
  avoidOutdoorActivityKeep: 'Avoid outdoor activity — keep windows closed if you can.',
  hazardous: 'Hazardous',
  healthWarningStayIndoors: 'Health warning — stay indoors, mask up if you must go out.',
  usage: 'Usage: `{prefix}airquality <city>`\n\nExample: `{prefix}airquality Accra` — map + pollutant table + health verdict',
  airQualityTitle: 'NEXORA • Air Quality',
  notFound: 'Location "{location}" not found.',
  noAirQualityData: 'No air quality data for that location.',
  usAqi: 'US AQI',
  euAqi: 'EU AQI',
  pm2: 'PM2.5',
  pm10: 'PM10',
  ozoneO: 'Ozone (O₃)',
  nitrogenDioxide: 'Nitrogen Dioxide',
  sulphurDioxide: 'Sulphur Dioxide',
  carbonMonoxide: 'Carbon Monoxide',
  title: '{emoji} {placeName}',
  aqi: 'AQI {usAqi} — {verdictLabel}',
  airQualityTitle2: '🌫️ AIR QUALITY — {locName}',
  pollutant: 'Pollutant',
  now: 'Now',
  openMeteoFooter: 'NEXORA • open-meteo',
  airQuality: '🌫️ *AIR QUALITY — {locName}*\n\n{rows}',
  verdictResult: '{emoji} *{verdictLabel}*\n\n{verdictNote}',
  updatedFooter: 'NEXORA • {locName} • updated {currentTime}',
  refresh: '🔄 Refresh',
};

/** US EPA AQI categories — the verdict emoji/text comes from here. */
function aqiVerdict(usAqi) {
  const v = Number(usAqi);
  if (!Number.isFinite(v)) return { emoji: '🌫️', label: TEXT.unknown, color: 'gray' };
  if (v <= 50)   return { emoji: '🟢', label: TEXT.good, color: 'green', note: TEXT.airQualityIsSatisfactory };
  if (v <= 100)  return { emoji: '🟡', label: TEXT.moderate, color: 'yellow', note: TEXT.acceptableButUnusuallySensitive };
  if (v <= 150)  return { emoji: '🟠', label: TEXT.unhealthyForSensitive, color: 'orange', note: TEXT.sensitiveGroupsChildrenElderly };
  if (v <= 200)  return { emoji: '🔴', label: TEXT.unhealthy, color: 'red', note: TEXT.everyoneShouldLimitProlonged };
  if (v <= 300)  return { emoji: '🟣', label: TEXT.veryUnhealthy, color: 'purple', note: TEXT.avoidOutdoorActivityKeep };
  return { emoji: '🟤', label: TEXT.hazardous, color: 'maroon', note: TEXT.healthWarningStayIndoors };
}

const fmt = (v, unit) => (v != null && Number.isFinite(Number(v)) ? `${v} ${unit}` : '—');

export default {
  name: 'airquality',
  aliases: ['aqi', 'air'],
  category: 'web',
  description: TEXT.description,
  cooldown: 6000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const location = args.join(' ').trim();
    if (!location) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.airQualityTitle
      );
    }

    await withReactionStatus(m, async () => {
      try {
        const geo = await (await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1`,
          { signal: AbortSignal.timeout(15000) },
        )).json();
        const place = geo.results?.[0];
        if (!place) throw new Error(fill(TEXT.notFound, { location: location }));

        const locName = `${place.name}, ${place.country}`;

        const aq = await (await fetch(
          `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${place.latitude}&longitude=${place.longitude}` +
          `&current=european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone`,
          { signal: AbortSignal.timeout(15000) },
        )).json();
        const cur = aq.current;
        if (!cur) throw new Error(TEXT.noAirQualityData);

        const verdict = aqiVerdict(cur.us_aqi);
        const tableRows = [
          [TEXT.usAqi, `${cur.us_aqi ?? '—'} ${verdict.emoji} ${verdict.label}`],
          [TEXT.euAqi, cur.european_aqi ?? '—'],
          [TEXT.pm2, fmt(cur.pm2_5, 'µg/m³')],
          [TEXT.pm10, fmt(cur.pm10, 'µg/m³')],
          [TEXT.ozoneO, fmt(cur.ozone, 'µg/m³')],
          [TEXT.nitrogenDioxide, fmt(cur.nitrogen_dioxide, 'µg/m³')],
          [TEXT.sulphurDioxide, fmt(cur.sulphur_dioxide, 'µg/m³')],
          [TEXT.carbonMonoxide, fmt(cur.carbon_monoxide, 'µg/m³')],
        ];

        // Real native map card, then the pollutant table
        const sent = await sendRealLocationCard(sock, m.from, m, {
          name: fill(TEXT.title, { emoji: verdict.emoji, placeName: place.name }),
          address: fill(TEXT.aqi, { usAqi: cur.us_aqi ?? '—', verdictLabel: verdict.label }),
          latitude: place.latitude,
          longitude: place.longitude,
        });
        try {
          await richTableCard(sock, m.from, {
            title: fill(TEXT.airQualityTitle2, { locName: locName.toUpperCase() }),
            headers: [TEXT.pollutant, TEXT.now],
            rows: tableRows,
            footer: TEXT.openMeteoFooter,
          }, { quoted: m });
        } catch {
          await sock.sendMessage(m.from, {
            text: fill(TEXT.airQuality, { locName: locName, rows: tableRows.map(([k, v]) => `• *${k}:* ${v}`).join('\n') }),
          }, { quoted: m });
        }

        // Verdict card + refresh
        await mixedCard(sock, m.from, {
          text: fill(TEXT.verdictResult, { emoji: verdict.emoji, verdictLabel: verdict.label.toUpperCase(), verdictNote: verdict.note || '' }),
          footer: fill(TEXT.updatedFooter, { locName: locName, currentTime: aq.current?.time ? cur.time.slice(11, 16) + ' local' : 'now' }),
        }, [
          { kind: 'action', label: TEXT.refresh, cmd: `${p}airquality ${location}` },
        ], { quoted: m });
      } catch (err) {
        await m.reply.error(fill(strings.common.failedAction, { action: 'Air quality lookup', error: err.message }));
        throw err;
      }
    });
  },
};
