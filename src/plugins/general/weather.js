import { geocodeFrom } from './locate.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { sendRealLocationCard } from '../../lib/richMap.js';
import { sendAIRichReply } from '../../lib/aiRichReply.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Live weather and forecast with a map card.',
  unknown: 'Unknown',
  usage: 'Usage: `{prefix}weather <city>`\n\nExamples:\n• `{prefix}weather Accra`\n• `{prefix}weather Kumasi`\n• `{prefix}weather Tokyo`',
  footer: '{botName} • Weather',
  sourceFooter: '{botName} • Open-Meteo',
  notFound: 'Couldn\'t find "{query}". Try a city name like `{prefix}weather Accra`.',
  today: 'Today',
  dayNames: [
    'Sun',
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
  ],
  cardAddress: '{condition} • {temp}°C (feels {feels}°)',
  forecastTitle: '{emoji} {city} — {days}-DAY FORECAST',
  markdown: '*{city} — {emoji} {condition}*\nNow: {temp}°C (feels like {feels}°C) • Humidity {humidity}% • Wind {wind} km/h\n\n| Day | Condition | Min/Max | Rain |\n| --- | --- | --- | --- |\n{table}',
  boxTitle: '{city} {emoji}',
  nowValue: '{temp}°C (feels {feels}°C)',
  boxRow: '{day}: {condition} • {temps} • Rain {rain}',
  action: 'Weather',
  labels: {
    day: 'Day', condition: 'Condition', minMax: 'Min/Max', rain: 'Rain',
    now: 'Now', humidity: 'Humidity', wind: 'Wind',
  },
  conditions: {
  0: ['Clear sky', '☀️'], 1: ['Mainly clear', '🌤'], 2: ['Partly cloudy', '⛅'], 3: ['Overcast', '☁️'],
  45: ['Fog', '🌫'], 48: ['Rime fog', '🌫'],
  51: ['Light drizzle', '🌦'], 53: ['Drizzle', '🌦'], 55: ['Dense drizzle', '🌦'],
  56: ['Freezing drizzle', '🌧'], 57: ['Freezing drizzle', '🌧'],
  61: ['Light rain', '🌧'], 63: ['Rain', '🌧'], 65: ['Heavy rain', '🌧'],
  66: ['Freezing rain', '🌧'], 67: ['Freezing rain', '🌧'],
  71: ['Light snow', '❄️'], 73: ['Snow', '❄️'], 75: ['Heavy snow', '❄️'], 77: ['Snow grains', '❄️'],
  80: ['Light showers', '🌦'], 81: ['Showers', '🌦'], 82: ['Violent showers', '⛈'],
  85: ['Snow showers', '🌨'], 86: ['Snow showers', '🌨'],
  95: ['Thunderstorm', '⛈'], 96: ['Storm + hail', '⛈'], 99: ['Storm + hail', '⛈'],
},
};

const wmo = (code) => TEXT.conditions[code] || [TEXT.unknown, '🌡'];

async function fetchWeather(lat, lon) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&timezone=auto&forecast_days=4`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`weather service returned ${res.status}`);
  return res.json();
}

export default {
  name: 'weather',
  aliases: ['w', 'forecast'],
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
        return await m.reply.warn(fill(TEXT.notFound, { query, prefix: p }));
      }

      const lat = Number(hit.lat);
      const lon = Number(hit.lon);
      const city = (hit.name && hit.name.trim()) || query;

      const wx = await fetchWeather(lat, lon);
      const cur = wx.current || {};
      const [curLabel, curEmoji] = wmo(cur.weather_code);

      const dayNames = TEXT.dayNames;
      const rows = (wx.daily?.time || []).map((iso, i) => {
        const [lbl, emo] = wmo(wx.daily.weather_code[i]);
        const d = new Date(iso + 'T12:00:00');
        return [
          i === 0 ? TEXT.today : dayNames[d.getDay()],
          `${emo} ${lbl}`,
          `${Math.round(wx.daily.temperature_2m_min[i])}° / ${Math.round(wx.daily.temperature_2m_max[i])}°`,
          `${wx.daily.precipitation_probability_max?.[i] ?? 0}%`,
        ];
      });

      const sent = await sendRealLocationCard(sock, m.from, m, {
        name: `${curEmoji} ${city}`,
        address: fill(TEXT.cardAddress, { condition: curLabel, temp: Math.round(cur.temperature_2m), feels: Math.round(cur.apparent_temperature) }),
        latitude: lat,
        longitude: lon,
      });
      try {
        const { richTableCard } = await import('../../lib/interactiveKit.js');
        await richTableCard(sock, m.from, {
          title: fill(TEXT.forecastTitle, { emoji: curEmoji, city: city.toUpperCase(), days: 4 }),
          headers: [TEXT.labels.day, TEXT.labels.condition, TEXT.labels.minMax, TEXT.labels.rain],
          rows,
          footer: fill(TEXT.sourceFooter, { botName: brand.name }),
        }, { quoted: m });
      } catch {
        /* table tier falls through to AIRich/plain below */
      }
      if (sent) return;

      const tableMd = rows
        .map((r) => `| ${r[0]} | ${r[1]} | ${r[2]} | ${r[3]} |`)
        .join('\n');
      const markdown = fill(TEXT.markdown, {
        city, emoji: curEmoji, condition: curLabel,
        temp: Math.round(cur.temperature_2m), feels: Math.round(cur.apparent_temperature),
        humidity: cur.relative_humidity_2m, wind: Math.round(cur.wind_speed_10m), table: tableMd,
      });

      const richSent = await sendAIRichReply(sock, m.from, m, { markdown, footer: fill(TEXT.sourceFooter, { botName: brand.name }) });
      if (richSent) return;

      await m.reply.box(fill(TEXT.boxTitle, { city, emoji: curEmoji }), [
        asciiBuilder.statRow(TEXT.labels.now, fill(TEXT.nowValue, { temp: Math.round(cur.temperature_2m), feels: Math.round(cur.apparent_temperature) })),
        asciiBuilder.statRow(TEXT.labels.humidity, `${cur.relative_humidity_2m}%`),
        asciiBuilder.statRow(TEXT.labels.wind, `${Math.round(cur.wind_speed_10m)} km/h`),
        '',
        ...rows.map((r) => fill(TEXT.boxRow, { day: r[0], condition: r[1], temps: r[2], rain: r[3] })),
      ]);
    } catch (err) {
      await m.reply.error(fill(strings.common.failedAction, { action: TEXT.action, error: err.message }));
    }
  },
};
