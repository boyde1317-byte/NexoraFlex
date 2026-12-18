import { createCanvas, loadImage, GlobalFonts } from "@napi-rs/canvas";
import { downloadContentFromMessage } from "baileys";
import { ytdlpDownload, cleanupDownload } from "../../lib/ytdlp.js";
import axios from "axios";
import sharp from "sharp";
import { randomUUID } from "crypto";
import { spawn } from "child_process";
import fs from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Create an animated glassmorphism menu video. Reply to an image and use canvasvid.',
  settings: '⚙️ *YOUR CANVASVID SETTINGS*\n\n• *Name:* {name}\n• *Greeting:* {greeting}\n• *ID pill:* {idText}\n• *Badge:* {badge}\n• *Japanese text:* {jpText}\n• *Song:* {songTitle} - {songArtist}\n• *Spotify:* {spotify}\n• *Theme:* {theme}{accent}\n• *Background:* {background}\n• *Blur BG:* {blur}\n• *Character:* {character}\n• *Avatar:* {avatar}\n• *RemoveBG:* {removebg}\n• *Time / Date:* {time} | {date}\n• *Duration:* {duration} seconds\n\n💡 Quick edit: `{prefix}{command} set <option> <value>`\n🔄 Reset all: `{prefix}{command} reset`\n⚡ _Credits: *Valen*_',
  savedPhoto: 'Saved photo',
  autoBackground: 'Auto (theme / photo)',
  useWhatsAppName: '_(use WhatsApp name)_',
  defaultGreeting: '_(HI <NAME>...!!)_',
  whatsAppNumber: '_(WhatsApp number)_',
  defaultBadge: 'Valen',
  defaultJp: 'ルビー',
  defaultSongTitle: 'Midnight Sakura',
  defaultSongArtist: 'Valen Studio',
  none: '_(none)_',
  defaultTheme: 'sakura',
  accentSuffix: ' (Accent: {accent})',
  auto: '_(auto)_',
  replyAuto: '_(reply/auto)_',
  whatsAppProfilePhoto: '_(WhatsApp profile photo)_',
  on: 'ON',
  off: 'OFF',
  autoLocalTime: 'Auto local time',
  today: 'Today',
  setOptions: '⚙️ *CanvasVid options:*\n• `{prefix}{command} set name <Your Name>`\n• `{prefix}{command} set greeting <Greeting Text>`\n• `{prefix}{command} set bg <url / #hex / #hex1,#hex2>` _(or reply with a photo)_\n• `{prefix}{command} set char <url>` _(or reply with a photo)_\n• `{prefix}{command} set avatar <url>` _(or reply with a photo)_\n• `{prefix}{command} set bento1|bento2|bento3 <url>` _(or reply with a photo)_\n• `{prefix}{command} set song <Title - Artist>`\n• `{prefix}{command} set jp <Katakana>`\n• `{prefix}{command} set id <Pill Text>`\n• `{prefix}{command} set badge <Badge Text>`\n• `{prefix}{command} set theme sakura|cyber|crimson`\n• `{prefix}{command} set accent <#hex>`\n• `{prefix}{command} set bgblur <0-30>`\n• `{prefix}{command} set time <12:25|auto>`\n• `{prefix}{command} set date <10/12/2026|auto>`\n• `{prefix}{command} set duration <3-30>`\n• `{prefix}{command} set removebg <on|off>`\n• `{prefix}{command} set spotify <url|off>`\n• `{prefix}{command} reset`\n\n⚡ _Credits: *Valen*_',
  resetDone: '🔄 All CanvasVid settings reset to defaults!',
  bgInvalid: '❌ Enter an image URL, local path (`assets/canval.jpg`), hex color (`#ff4d8d`), or reply with a photo!',
  charInvalid: '❌ Enter an image URL or reply with a character photo!',
  avatarInvalid: '❌ Enter an image URL or reply with an avatar photo!',
  bentoInvalid: '❌ Enter an image URL or reply with a photo for {key}!',
  themeInvalid: '❌ Theme must be one of: `sakura`, `cyber`, or `crimson`!',
  accentInvalid: '❌ Enter a hex color code, for example: `#00e5ff`',
  blurInvalid: '❌ Enter a blur value from 0–30!',
  timeInvalid: '❌ Time format must be `HH:MM`, for example: `12:25`!',
  spotifyInvalid: '❌ Enter a valid Spotify URL!',
  unknownOption: '❌ Unknown option `{key}`. Type `{prefix}{command} set` to see the list.',
  updated: '✅ Updated *{key}*!\n\n{status}',
  friend: 'FRIEND',
  menuCaption: 'HELLO *{name}*, WELCOME TO `{botName}` 🌸\n\n• *Prefix:* `{prefix}`\n• *Date:* {date}\n{totalLine}{categories}\n💡 Type `{prefix}help <category>` to open a category\n⚡ _Menu style 7 • {total} commands_',
  menuTotal: '• *Total Features:* {total}\n',
  menuCategories: '\n*📂 MENU CATEGORIES:*\n{rows}\n',
  menuCategoryRow: '◦ *{category}* ({count})',
  help: '🌸 *ANIME GLASS CANVAS VIDEO*\n\n*Direct usage:*\nReply with a character/background photo (or photo + audio), then type:\n> {prefix}{command} Name | Title - Artist | ヤエミコ | 0851xxx\n\n*Or use flexible flags:*\n• `--name Ruby` • `--greeting MY QUEEN` • `--badge RUBY`\n• `--song Cupid - FIFTY FIFTY` • `--jp ルビー` • `--id 0851xxx`\n• `--bg <url / #hex / #hex1,#hex2>` • `--bgblur 0..30`\n• `--char <url>` • `--avatar <url>` • `--bento1/2/3 <url>`\n• `--theme sakura|cyber|crimson` • `--accent #hex`\n• `--time 12:25` • `--date 10/12/2026` • `--duration 8`\n• `--removebg` • `--spotify <url>`\n\n*Save settings permanently:*\n• `{prefix}{command} set bg <url/#hex>` _(or reply with a photo)_\n• `{prefix}{command} set name <Name>` _(and other options)_\n• `{prefix}{command} config` _(check settings)_ | `{prefix}{command} reset`\n\n⚡ _Credits: *Valen*_',
  ownerReset: '🔒 Owner only to reset Menu2 settings!',
  resetAll: '🔄 All {scope} settings reset to defaults!',
  menu2Word: 'Menu2',
  canvasVidWord: 'CanvasVid',
  ownerChange: '🔒 Owner only to change Menu2 global settings!',
  userWord: 'USER',
  videoCaption: '🌸 *Canvas Glass Video* ({theme})\n👤 *{name}* | 🎵 _{songTitle} - {songArtist}_{tip}\n⚡ _Credits: *Valen*_',
  fallbackTip: '\n💡 _Tip: Reply with a character photo to replace the default!_',
  buildAction: 'Building the Canvas Video',
};

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 24;
const DEFAULT_DURATION = 8;
const MAX_DURATION = 30;
const TEMP_DIR = "/tmp/nexora-canvasvid";
const PRESET_FILE = "/tmp/nexora-canvasvid-presets.json";
const ASSET_DIR = "/tmp/nexora-canvasvid-assets";
const ROOT_DIR = process.cwd();
const DEFAULT_MENU2_BG = "";
const FONT_JP_PATH = "";

function resolveLocalAssetPath(ref = "") {
  const raw = String(ref || "").trim();
  if (!raw || /^https?:\/\//i.test(raw)) return "";
  const candidate = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(ROOT_DIR, raw);
  if (!candidate.startsWith(ROOT_DIR + path.sep) && candidate !== ROOT_DIR) return "";
  return existsSync(candidate) ? candidate : "";
}
if (existsSync(FONT_JP_PATH)) {
  try {
    GlobalFonts.registerFromPath(FONT_JP_PATH, "NotoSansJP");
  } catch {}
}
const FONT_SANS = '"DejaVu Sans", "NotoSansJP", sans-serif';
const FONT_JP = '"NotoSansJP", "DejaVu Sans", sans-serif';

function bersihkanTeks(str = "") {
  return String(str || "")
    .normalize("NFKC")
    .replace(/[\u0300-\u036f\u0483-\u0489\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u08d3-\u08ff\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const THEMES = {
  sakura: {
    name: "Sakura Glass",
    bgTop: "#2b0f1f",
    bgMid: "#6b2143",
    bgBot: "#1c0a16",
    accent: "#ff6b9d",
    accentSoft: "#ffb3cc",
    glassTint: "rgba(255, 238, 245, 0.18)",
    glassBorder: "rgba(255, 255, 255, 0.72)",
    petalColors: ["#ffb7d5", "#ff8ab8", "#ffe0ee", "#ff5c99"],
    calBadge: "#f26b8a",
  },
  cyber: {
    name: "Cyber Mecha",
    bgTop: "#091124",
    bgMid: "#1b1442",
    bgBot: "#060a14",
    accent: "#00e5ff",
    accentSoft: "#90f1ff",
    glassTint: "rgba(210, 240, 255, 0.14)",
    glassBorder: "rgba(180, 245, 255, 0.72)",
    petalColors: ["#00e5ff", "#ff4da6", "#a685ff", "#ffffff"],
    calBadge: "#00b4d8",
  },
  crimson: {
    name: "Ruby Aspirants",
    bgTop: "#1f0711",
    bgMid: "#521229",
    bgBot: "#12040a",
    accent: "#ff2e63",
    accentSoft: "#ff85a2",
    glassTint: "rgba(255, 225, 232, 0.16)",
    glassBorder: "rgba(255, 220, 230, 0.72)",
    petalColors: ["#ff4d79", "#ff99b3", "#ffd6e0", "#e61c5d"],
    calBadge: "#e62e5c",
  },
};

function getFfmpegBin() {
  return process.env.FFMPEG_PATH || "ffmpeg";
}

function unwrapMessage(msg) {
  let cur = msg;
  for (let i = 0; i < 4 && cur; i++) {
    if (cur.ephemeralMessage?.message) cur = cur.ephemeralMessage.message;
    else if (cur.viewOnceMessage?.message) cur = cur.viewOnceMessage.message;
    else if (cur.viewOnceMessageV2?.message) cur = cur.viewOnceMessageV2.message;
    else if (cur.viewOnceMessageV2Extension?.message) cur = cur.viewOnceMessageV2Extension.message;
    else break;
  }
  return cur;
}

function extractMediaFromNode(node) {
  const m = unwrapMessage(node);
  if (!m) return { text: "", imgMsg: null, imgType: "image", audioMsg: null, vidMsg: null };
  const docImg = m.documentMessage && /^image\//i.test(m.documentMessage.mimetype || "") ? m.documentMessage : null;
  const imgMsg = m.imageMessage || docImg || m.stickerMessage || null;
  const imgType = m.imageMessage ? "image" : docImg ? "document" : m.stickerMessage ? "sticker" : "image";
  const text = String(
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    ""
  ).trim();
  return {
    text,
    imgMsg,
    imgType,
    audioMsg: m.audioMessage || null,
    vidMsg: m.videoMessage || null,
  };
}

function extractQuotedInfo(m) {
  if (m?.quoted?.message) {
    const quoted = extractMediaFromNode(m.quoted.message);
    if (quoted.imgMsg || quoted.vidMsg || quoted.audioMsg || quoted.text) return quoted;
  }
  const direct = extractMediaFromNode(m?.message);
  if (direct.imgMsg || direct.vidMsg || direct.audioMsg) return direct;

  const ctx =
    m?.message?.extendedTextMessage?.contextInfo ||
    m?.message?.imageMessage?.contextInfo ||
    m?.message?.videoMessage?.contextInfo;
  if (!ctx?.quotedMessage) return { text: "", imgMsg: null, imgType: "image", audioMsg: null, vidMsg: null };

  return extractMediaFromNode(ctx.quotedMessage);
}

async function downloadBaileysMedia(msg, type) {
  const keyMap = {
    image: "imageMessage",
    audio: "audioMessage",
    video: "videoMessage",
    document: "documentMessage",
    sticker: "stickerMessage",
  };
  const key = keyMap[type] || "imageMessage";
  const stream = await downloadContentFromMessage({ [key]: msg }, type);
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function fetchDefaultAnimeChar() {
  const apis = [
    { url: "https://nekos.best/api/v2/waifu", pick: (d) => d?.results?.[0]?.url },
    { url: "https://api.waifu.pics/sfw/waifu", pick: (d) => d?.url },
  ];
  for (const api of apis) {
    try {
      const { data } = await axios.get(api.url, { timeout: 10000 });
      const imgUrl = api.pick(data);
      if (imgUrl) return await fetchBuffer(imgUrl);
    } catch {}
  }
  return null;
}

async function fetchBuffer(url) {
  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 20000,
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36" },
  });
  return Buffer.from(res.data);
}

async function bufferToLoadableImage(buf) {
  const pngBuf = await sharp(buf).rotate().png().toBuffer();
  return loadImage(pngBuf);
}

function getUserKey(m) {
  return String(m?.sender || m?.senderPn || "default").replace(/[^a-zA-Z0-9._@-]/g, "_");
}

async function loadPresets() {
  try {
    const raw = await fs.readFile(PRESET_FILE, "utf8");
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

async function savePresets(data) {
  await fs.mkdir(path.dirname(PRESET_FILE), { recursive: true });
  await fs.writeFile(PRESET_FILE, JSON.stringify(data, null, 2));
}

function parseHexList(val = "") {
  const tokens = String(val || "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!tokens.length) return null;
  const valid = tokens.every((t) => /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(t));
  return valid ? tokens : null;
}

function parseCustomDate(str, fallbackDate) {
  const s = String(str || "").trim();
  if (!s) return fallbackDate;
  let y, m, d;
  let m1 = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  let m2 = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m1) {
    y = Number(m1[1]); m = Number(m1[2]); d = Number(m1[3]);
  } else if (m2) {
    d = Number(m2[1]); m = Number(m2[2]); y = Number(m2[3]);
  } else {
    return fallbackDate;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1970 || y > 2100) return fallbackDate;
  const dt = new Date(fallbackDate.getTime());
  dt.setFullYear(y, m - 1, d);
  return dt;
}

function wallClockDate(timeZone = "Asia/Jakarta", source = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(source).reduce((acc, part) => {
    if (part.type !== "literal") acc[part.type] = part.value;
    return acc;
  }, {});
  return new Date(Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  ));
}

function parseSongPair(val, opts) {
  const parts = String(val || "").split(/\s*-\s*/);
  if (parts[0]) opts.songTitle = parts[0].trim();
  if (parts.length > 1) opts.songArtist = parts.slice(1).join(" - ").trim();
}

function parseOptions(rawText = "", preset = {}) {
  const opts = {
    nama: preset.nama || "",
    sapaan: preset.sapaan || "",
    idText: preset.idText || "",
    badge: preset.badge || "Valen",
    jpText: preset.jpText || "ルビー",
    songTitle: preset.songTitle || "Midnight Sakura",
    songArtist: preset.songArtist || "Valen Studio",
    theme: preset.theme || "sakura",
    accent: preset.accent || "",
    duration: Number(preset.duration) || DEFAULT_DURATION,
    bgUrl: preset.bgUrl || "",
    bgColors: Array.isArray(preset.bgColors) ? preset.bgColors : null,
    bgFile: preset.bgFile || "",
    bgBlur: preset.bgBlur !== undefined ? Number(preset.bgBlur) : null,
    charUrl: preset.charUrl || "",
    charFile: preset.charFile || "",
    avatarUrl: preset.avatarUrl || "",
    avatarFile: preset.avatarFile || "",
    bento1: preset.bento1 || "",
    bento2: preset.bento2 || "",
    bento3: preset.bento3 || "",
    spotifyUrl: preset.spotifyUrl || "",
    removebg: Boolean(preset.removebg),
    jam: preset.jam || "",
    tanggal: preset.tanggal || "",
    timeZone: preset.timeZone || "",
    gifMode: null,
  };

  let str = String(rawText || "").trim();

  // Capture flag values inside quotes or multi-word values until the next flag or |
  const extractFlag = (names, cb) => {
    const group = Array.isArray(names) ? names.join("|") : names;
    const re = new RegExp(`(?:^|\\s)--(?:${group})\\s+(?:"([^"]+)"|'([^']+)'|([\\s\\S]*?))(?=\\s+--|\\s*\\||$)`, "gi");
    str = str.replace(re, (_, dq, sq, bare) => {
      const val = String(dq ?? sq ?? bare ?? "").trim();
      if (val) cb(val);
      return " ";
    });
  };

  extractFlag(["theme"], (v) => {
    const t = v.toLowerCase();
    if (THEMES[t]) opts.theme = t;
  });
  extractFlag(["accent", "color"], (v) => {
    const hex = parseHexList(v);
    if (hex?.[0]) opts.accent = hex[0];
  });
  extractFlag(["duration"], (v) => {
    opts.duration = Math.min(MAX_DURATION, Math.max(3, Number(v) || DEFAULT_DURATION));
  });
  extractFlag(["bg", "background"], (v) => {
    if (/^(auto|default|none|remove)$/i.test(v)) {
      opts.bgUrl = ""; opts.bgColors = null; opts.bgFile = "";
    } else if (/^https?:\/\//i.test(v)) {
      opts.bgUrl = v; opts.bgColors = null; opts.bgFile = "";
    } else {
      const localPath = resolveLocalAssetPath(v);
      if (localPath) {
        opts.bgFile = localPath; opts.bgUrl = ""; opts.bgColors = null;
      } else {
        const hex = parseHexList(v);
        if (hex) { opts.bgColors = hex; opts.bgUrl = ""; opts.bgFile = ""; }
      }
    }
  });
  extractFlag(["bgblur", "blur"], (v) => {
    const n = Number(v);
    if (!Number.isNaN(n)) opts.bgBlur = Math.min(30, Math.max(0, n));
  });
  extractFlag(["char"], (v) => {
    if (/^https?:\/\//i.test(v)) { opts.charUrl = v; opts.charFile = ""; }
  });
  extractFlag(["avatar", "pfp", "pp"], (v) => {
    if (/^https?:\/\//i.test(v)) { opts.avatarUrl = v; opts.avatarFile = ""; }
  });
  extractFlag(["bento1"], (v) => { if (/^https?:\/\//i.test(v)) opts.bento1 = v; });
  extractFlag(["bento2"], (v) => { if (/^https?:\/\//i.test(v)) opts.bento2 = v; });
  extractFlag(["bento3"], (v) => { if (/^https?:\/\//i.test(v)) opts.bento3 = v; });
  extractFlag(["spotify", "sp"], (v) => { if (/^https?:\/\//i.test(v)) opts.spotifyUrl = v; });
  extractFlag(["time"], (v) => {
    if (/^\d{1,2}:\d{2}$/.test(v)) opts.jam = v;
  });
  extractFlag(["date"], (v) => { opts.tanggal = v; });
  extractFlag(["jp", "katakana"], (v) => { opts.jpText = v; });
  extractFlag(["id", "number"], (v) => { opts.idText = v; });
  extractFlag(["badge"], (v) => { opts.badge = v; });
  extractFlag(["greeting"], (v) => { opts.sapaan = v; });
  extractFlag(["title"], (v) => { opts.songTitle = v; });
  extractFlag(["artist"], (v) => { opts.songArtist = v; });
  extractFlag(["song", "music"], (v) => { parseSongPair(v, opts); });
  extractFlag(["name"], (v) => { opts.nama = v; });

  if (/--nobgblur\b/i.test(str)) {
    opts.bgBlur = 0;
    str = str.replace(/--nobgblur\b/gi, " ");
  }
  if (/--removebg\b/i.test(str)) {
    opts.removebg = true;
    str = str.replace(/--removebg\b/gi, " ");
  }
  if (/--noremovebg\b/i.test(str)) {
    opts.removebg = false;
    str = str.replace(/--noremovebg\b/gi, " ");
  }
  if (/--gif\b/i.test(str)) {
    opts.gifMode = true;
    str = str.replace(/--gif\b/gi, " ");
  }
  if (/--(?:video|nogif)\b/i.test(str)) {
    opts.gifMode = false;
    str = str.replace(/--(?:video|nogif)\b/gi, " ");
  }

  const clean = str.trim();
  if (clean) {
    const parts = clean.split("|").map((s) => s.trim()).filter(Boolean);
    if (parts[0]) opts.nama = parts[0];
    if (parts[1]) parseSongPair(parts[1], opts);
    if (parts[2]) opts.jpText = parts[2];
    if (parts[3]) opts.idText = parts[3];
  }

  return opts;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCoverImage(ctx, img, x, y, w, h) {
  const iw = img.width;
  const ih = img.height;
  const scale = Math.max(w / iw, h / ih);
  const nw = iw * scale;
  const nh = ih * scale;
  ctx.drawImage(img, x + (w - nw) / 2, y + (h - nh) / 2, nw, nh);
}

function drawContainImage(ctx, img, x, y, w, h) {
  const iw = img.width;
  const ih = img.height;
  const scale = Math.min(w / iw, h / ih);
  const nw = iw * scale;
  const nh = ih * scale;
  ctx.drawImage(img, x + (w - nw) / 2, y + (h - nh) / 2, nw, nh);
}

function drawStarFlare(ctx, x, y, size, alpha, color = "#ffffff") {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
  grad.addColorStop(0, color);
  grad.addColorStop(0.25, "rgba(255,255,255,0.7)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, size, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 2; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.95, size * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(p) {
  const x = clamp01(p);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBack(p) {
  const x = clamp01(p);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function animProgress(t, start, dur) {
  return clamp01((t - start) / dur);
}

function drawSocialDockIcons(ctx, x, y, w, h, t = 99) {
  const labels = ["Q", "♪", "▶", "f", "◎", "𝕏"];
  const gap = h / (labels.length + 0.4);
  const cx = x + w / 2;
  labels.forEach((lbl, idx) => {
    const p = animProgress(t, 0.55 + idx * 0.12, 0.35);
    if (p <= 0) return;
    const scale = easeOutBack(p);
    const cy = y + gap * (idx + 0.7);
    ctx.save();
    ctx.globalAlpha = easeOutCubic(p);
    ctx.translate(cx - (1 - easeOutCubic(p)) * 18, cy);
    ctx.scale(scale, scale);

    ctx.fillStyle = "#111116";
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = `bold 20px ${FONT_SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(lbl, 0, 1);
    ctx.restore();
  });
}

function drawBottomDockIcons(ctx, x, y, w, h, t = 99) {
  const apps = [
    { bg: "#00a4ef", fg: "#ffffff", txt: "❖" },
    { bg: "#1db954", fg: "#111111", txt: "●" },
    { bg: "#001e36", fg: "#31a8ff", txt: "Ps" },
    { bg: "#ffffff", fg: "#ea4335", txt: "◉" },
    { bg: "#330000", fg: "#ff9a00", txt: "Ai" },
    { bg: "#5865f2", fg: "#ffffff", txt: "DC" },
  ];
  const step = w / (apps.length + 0.6);
  const cy = y + h / 2;
  apps.forEach((app, idx) => {
    const p = animProgress(t, 1.65 + idx * 0.11, 0.38);
    if (p <= 0) return;
    const scale = easeOutBack(p);
    const offsetY = (1 - easeOutCubic(p)) * 28;
    const cx = x + step * (idx + 0.8);
    ctx.save();
    ctx.globalAlpha = easeOutCubic(p);
    ctx.translate(cx, cy + offsetY);
    ctx.scale(scale, scale);

    ctx.fillStyle = app.bg;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = app.fg;
    ctx.font = `bold 18px ${FONT_SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(app.txt, 0, 1);
    ctx.restore();
  });
}

function drawCalendarCard(ctx, x, y, w, h, theme, now) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 18);
  ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
  ctx.fill();

  const year = now.getFullYear();
  const monthIdx = now.getMonth();
  const today = now.getDate();
  const monthNames = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];

  roundRectPath(ctx, x + 12, y + 12, 68, 28, 8);
  ctx.fillStyle = theme.calBadge;
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = `bold 16px ${FONT_SANS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(year), x + 46, y + 26);

  ctx.fillStyle = "#3c3238";
  ctx.font = `bold 15px ${FONT_SANS}`;
  ctx.textAlign = "left";
  ctx.fillText(monthNames[monthIdx], x + 90, y + 26);

  const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const colW = (w - 24) / 7;
  ctx.font = `bold 9px ${FONT_SANS}`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#7a6972";
  days.forEach((d, i) => {
    ctx.fillText(d, x + 12 + colW * (i + 0.5), y + 54);
  });

  const firstDay = new Date(year, monthIdx, 1).getDay();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  ctx.font = `bold 11px ${FONT_SANS}`;

  for (let d = 1; d <= daysInMonth; d++) {
    const slot = firstDay + (d - 1);
    const col = slot % 7;
    const row = Math.floor(slot / 7);
    const dx = x + 12 + colW * (col + 0.5);
    const dy = y + 76 + row * 25;

    if (d === today) {
      ctx.fillStyle = theme.calBadge;
      ctx.beginPath();
      ctx.arc(dx, dy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
    } else {
      ctx.fillStyle = col === 0 ? theme.calBadge : "#4a3d44";
    }
    ctx.fillText(String(d), dx, dy + 1);
  }
  ctx.restore();
}

async function buildStaticBaseLayer(assets, opts, theme, now) {
  const base = createCanvas(WIDTH, HEIGHT);
  const ctx = base.getContext("2d");

  // 1. Background scenic / solid / gradient
  if (assets.bgImg) {
    drawCoverImage(ctx, assets.bgImg, 0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "rgba(25, 10, 20, 0.22)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  } else {
    const colors = Array.isArray(opts.bgColors) && opts.bgColors.length ? opts.bgColors : null;
    if (colors && colors.length === 1) {
      ctx.fillStyle = colors[0];
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    } else {
      const bgGrad = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
      if (colors && colors.length >= 2) {
        colors.forEach((col, idx) => {
          bgGrad.addColorStop(idx / (colors.length - 1), col);
        });
      } else {
        bgGrad.addColorStop(0, theme.bgTop);
        bgGrad.addColorStop(0.5, theme.bgMid);
        bgGrad.addColorStop(1, theme.bgBot);
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    // Atmospheric sakura/mecha bokeh glow
    for (let i = 0; i < 16; i++) {
      const gx = ((i * 197) % WIDTH);
      const gy = ((i * 131) % HEIGHT);
      const gr = 90 + (i % 5) * 45;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
      g.addColorStop(0, `${theme.accent}33`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Create pre-blurred background for authentic frosted glass panels
  const blurCanvas = createCanvas(WIDTH, HEIGHT);
  const bCtx = blurCanvas.getContext("2d");
  bCtx.filter = "blur(16px) brightness(1.06)";
  bCtx.drawImage(base, 0, 0);
  bCtx.filter = "none";

  const drawGlassPanel = (px, py, pw, ph, pr) => {
    ctx.save();
    roundRectPath(ctx, px, py, pw, ph, pr);
    ctx.clip();
    ctx.drawImage(blurCanvas, 0, 0);
    ctx.fillStyle = theme.glassTint;
    ctx.fillRect(px, py, pw, ph);
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, px, py, pw, ph, pr);
    ctx.strokeStyle = theme.glassBorder;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  };

  // 2. Left Vertical Dock + Main Glass Frame + Bottom Dock Pill (empty glass frames appear first)
  drawGlassPanel(44, 78, 96, 544, 48);
  drawGlassPanel(194, 72, 994, 556, 44);
  drawGlassPanel(405, 586, 470, 74, 37);

  return base;
}

function createVideoRenderer(baseCanvas, assets, opts, theme, totalDuration, now = new Date(Date.now() + 7 * 3600 * 1000)) {
  const frame = createCanvas(WIDTH, HEIGHT);
  const ctx = frame.getContext("2d");

  // Pre-render static calendar card once for fast frame composition
  const calCanvas = createCanvas(224, 224);
  drawCalendarCard(calCanvas.getContext("2d"), 0, 0, 224, 224, theme, now);

  const daysName = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const timeStr = opts.jam || `${hh}:${mm}`;
  const dayStr = daysName[now.getDay()];
  const dateStr = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}`;
  const greetClean = bersihkanTeks(opts.nama || "DEAR") || "DEAR";
  const greetName = greetClean.toUpperCase().slice(0, 16);
  const jpChars = Array.from(opts.jpText || "ルビー").slice(0, 8);
  const bentoCards = [
    { x: 904, y: 204, w: 132, h: 256, img: assets.bento1, delay: 0.85 },
    { x: 1046, y: 204, w: 104, h: 122, img: assets.bento2, delay: 1.0 },
    { x: 1046, y: 338, w: 104, h: 122, img: assets.bento3, delay: 1.15 },
  ];

  const rand01 = (seed) => {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const petals = Array.from({ length: 34 }, (_, i) => ({
    x: rand01(i + 1) * WIDTH,
    y: rand01(i + 101) * HEIGHT,
    size: 6 + (i % 5) * 2.5,
    vx: -28 - (i % 4) * 14,
    vy: 38 + (i % 5) * 16,
    rot: (i * 0.7) % (Math.PI * 2),
    vrot: (i % 2 === 0 ? 1 : -1) * (0.9 + (i % 3) * 0.5),
    color: theme.petalColors[i % theme.petalColors.length],
    alpha: 0.55 + (i % 4) * 0.1,
  }));

  function render(t) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.drawImage(baseCanvas, 0, 0);

    // A. Left Vertical Social Dock Icons (staggered pop-in 0.55s - 1.50s)
    drawSocialDockIcons(ctx, 44, 78, 96, 544, t);

    // B. Top-Left Clock, Date & Calendar (fade + slide in 1.25s - 2.25s)
    const clockP = easeOutCubic(animProgress(t, 1.25, 0.75));
    if (clockP > 0) {
      ctx.save();
      ctx.globalAlpha = clockP;
      ctx.translate((1 - clockP) * -28, 0);
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold 64px ${FONT_SANS}`;
      ctx.textAlign = "left";
      ctx.fillText(timeStr, 236, 166);

      ctx.font = `bold 20px ${FONT_SANS}`;
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fillText(`${dayStr}   ${dateStr}`, 238, 200);
      ctx.restore();
    }

    const calP = easeOutCubic(animProgress(t, 1.45, 0.75));
    if (calP > 0) {
      ctx.save();
      ctx.globalAlpha = calP;
      ctx.drawImage(calCanvas, 236, 230 + (1 - calP) * 20);
      ctx.restore();
    }

    // C. Right-Side Bento Photo Grid (staggered pop-in 0.85s - 1.65s)
    bentoCards.forEach((c) => {
      const bp = animProgress(t, c.delay, 0.5);
      if (bp <= 0) return;
      const e = easeOutCubic(bp);
      const sc = 0.88 + 0.12 * easeOutBack(bp);
      const cx = c.x + c.w / 2;
      const cy = c.y + c.h / 2;
      ctx.save();
      ctx.globalAlpha = e;
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      ctx.translate(-cx, -cy);

      ctx.save();
      roundRectPath(ctx, c.x, c.y, c.w, c.h, 16);
      ctx.clip();
      if (c.img) {
        drawCoverImage(ctx, c.img, c.x, c.y, c.w, c.h);
      } else {
        const g = ctx.createLinearGradient(c.x, c.y, c.x + c.w, c.y + c.h);
        g.addColorStop(0, theme.accent);
        g.addColorStop(1, theme.bgMid);
        ctx.fillStyle = g;
        ctx.fillRect(c.x, c.y, c.w, c.h);
      }
      ctx.restore();

      roundRectPath(ctx, c.x, c.y, c.w, c.h, 16);
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    });

    // D. Top-Right Badge, ID Pill, Avatar & Greeting (staggered 0.90s - 2.30s)
    const badgeP = animProgress(t, 0.9, 0.45);
    if (badgeP > 0) {
      const sc = easeOutBack(badgeP);
      ctx.save();
      ctx.globalAlpha = easeOutCubic(badgeP);
      ctx.translate(900, 128);
      ctx.scale(sc, sc);
      ctx.fillStyle = "#00c4cc";
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      const badgeLabel = bersihkanTeks(opts.badge || "Valen").slice(0, 7) || "Valen";
      ctx.fillStyle = "#ffffff";
      ctx.font = `italic bold ${badgeLabel.length > 5 ? 9 : 11}px ${FONT_SANS}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeLabel, 0, 1);
      ctx.restore();
    }

    const avatarP = animProgress(t, 1.05, 0.45);
    if (avatarP > 0) {
      const sc = easeOutBack(avatarP);
      ctx.save();
      ctx.globalAlpha = easeOutCubic(avatarP);
      ctx.translate(1126, 127);
      ctx.scale(sc, sc);
      ctx.translate(-1126, -127);

      ctx.save();
      ctx.beginPath();
      ctx.arc(1126, 127, 26, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      if (assets.avatarImg) {
        drawCoverImage(ctx, assets.avatarImg, 1100, 101, 52, 52);
      } else {
        ctx.fillStyle = theme.accent;
        ctx.fillRect(1100, 101, 52, 52);
      }
      ctx.restore();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(1126, 127, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const idPillP = easeOutCubic(animProgress(t, 1.55, 0.55));
    if (idPillP > 0) {
      ctx.save();
      ctx.globalAlpha = idPillP;
      ctx.translate((1 - idPillP) * 24, 0);
      roundRectPath(ctx, 926, 108, 184, 38, 19);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fill();
      ctx.fillStyle = "#332a30";
      ctx.font = `bold 15px ${FONT_SANS}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(opts.idText || "VALEN-BOT").slice(0, 16), 1018, 128);
      ctx.restore();
    }

    const greetP = easeOutCubic(animProgress(t, 1.85, 0.55));
    if (greetP > 0) {
      const sapaanText = opts.sapaan
        ? (bersihkanTeks(opts.sapaan) || `HI ${greetName}...!!`).slice(0, 24)
        : `HI ${greetName}...!!`;
      ctx.save();
      ctx.globalAlpha = greetP;
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 10;
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold 24px ${FONT_SANS}`;
      ctx.textAlign = "right";
      ctx.fillText(sapaanText, 1142 + (1 - greetP) * 18, 184);
      ctx.restore();
    }

    // E. Vertical Japanese Text beside character (letter-by-letter reveal 1.75s - 2.45s)
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 10;
    ctx.font = `bold 24px ${FONT_JP}`;
    ctx.textAlign = "center";
    jpChars.forEach((ch, idx) => {
      const jpP = easeOutCubic(animProgress(t, 1.75 + idx * 0.1, 0.35));
      if (jpP <= 0) return;
      ctx.globalAlpha = jpP;
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fillText(ch, 838, 224 + idx * 30 - (1 - jpP) * 10);
    });
    ctx.restore();

    // F. Center Character Pop-out (fade + scale-in 0.45s - 1.35s, then gentle float)
    if (assets.charImg) {
      const charP = easeOutCubic(animProgress(t, 0.45, 0.85));
      if (charP > 0) {
        const floatY = Math.sin(t * 2.1) * 6;
        const pulseScale = (0.9 + 0.1 * charP) * (1 + Math.sin(t * 1.4) * 0.008);
        const cw = 430 * pulseScale;
        const ch = 640 * pulseScale;
        const cx = 635 - cw / 2;
        const cy = 350 - ch / 2 + floatY + (1 - charP) * 26;
        ctx.save();
        ctx.globalAlpha = charP;
        ctx.shadowColor = "rgba(0,0,0,0.38)";
        ctx.shadowBlur = 24;
        drawContainImage(ctx, assets.charImg, cx, cy, cw, ch);
        ctx.restore();
      }
    }

    // G. Bottom-Right Music Player Card (slide-up + fade-in 1.95s - 2.65s)
    const musicP = easeOutCubic(animProgress(t, 1.95, 0.65));
    if (musicP > 0) {
      const mx = 860, my = 476 + (1 - musicP) * 28, mw = 300, mh = 92;
      ctx.save();
      ctx.globalAlpha = musicP;
      roundRectPath(ctx, mx, my, mw, mh, 18);
      ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Album thumb
      roundRectPath(ctx, mx + 12, my + 12, 68, 68, 12);
      ctx.save();
      ctx.clip();
      if (assets.bento1 || assets.avatarImg) {
        drawCoverImage(ctx, assets.bento1 || assets.avatarImg, mx + 12, my + 12, 68, 68);
      } else {
        ctx.fillStyle = theme.accent;
        ctx.fillRect(mx + 12, my + 12, 68, 68);
      }
      ctx.restore();

      ctx.fillStyle = "#ffffff";
      ctx.font = `bold 15px ${FONT_SANS}`;
      ctx.textAlign = "left";
      ctx.fillText(String(opts.songTitle).slice(0, 20), mx + 92, my + 30);
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.font = `12px ${FONT_SANS}`;
      ctx.fillText(String(opts.songArtist).slice(0, 24), mx + 92, my + 48);

      // Progress bar
      const prog = Math.min(1, Math.max(0, t / totalDuration));
      roundRectPath(ctx, mx + 92, my + 60, 190, 5, 3);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fill();
      roundRectPath(ctx, mx + 92, my + 60, Math.max(6, 190 * prog), 5, 3);
      ctx.fillStyle = theme.accentSoft;
      ctx.fill();

      // Controls + mini equalizer
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold 13px ${FONT_SANS}`;
      ctx.textAlign = "center";
      ctx.fillText("⏮   ❚❚   ⏭", mx + 168, my + 80);

      for (let b = 0; b < 4; b++) {
        const bh = 4 + Math.abs(Math.sin(t * 7 + b * 1.3)) * 10;
        ctx.fillStyle = theme.accentSoft;
        ctx.fillRect(mx + 252 + b * 7, my + 82 - bh, 4, bh);
      }
      ctx.restore();
    }

    // H. Bottom Horizontal App Dock Icons (staggered pop-up 1.65s - 2.65s)
    drawBottomDockIcons(ctx, 405, 586, 470, 74, t);

    // Falling Sakura Petals / Particles
    petals.forEach((p) => {
      const px = ((p.x + p.vx * t) % WIDTH + WIDTH) % WIDTH;
      const py = ((p.y + p.vy * t) % HEIGHT + HEIGHT) % HEIGHT;
      const rot = p.rot + p.vrot * t;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Corner Lens Flare Sparkles on Glass Frame
    const pulse1 = 0.55 + 0.45 * Math.sin(t * 3.2);
    const pulse2 = 0.55 + 0.45 * Math.cos(t * 2.8);
    drawStarFlare(ctx, 214, 92, 26, pulse1);
    drawStarFlare(ctx, 1168, 92, 22, pulse2);
    drawStarFlare(ctx, 214, 608, 22, pulse2);
    drawStarFlare(ctx, 1168, 608, 28, pulse1);

    // Fade in / Fade out
    const fade = Math.min(1, t / 0.45, (totalDuration - t) / 0.55);
    if (fade < 1) {
      ctx.fillStyle = `rgba(0, 0, 0, ${1 - Math.max(0, fade)})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    return frame;
  }

  return { render };
}

async function renderCanvasVideo(renderer, totalDuration, audioPath, outputPath) {
  const totalFrames = Math.max(1, Math.ceil(totalDuration * FPS));
  const ffmpegBin = getFfmpegBin();
  const ffArgs = [
    "-y",
    "-f", "rawvideo",
    "-pix_fmt", "rgba",
    "-s", `${WIDTH}x${HEIGHT}`,
    "-r", String(FPS),
    "-i", "pipe:0",
    ...(audioPath ? ["-i", audioPath] : []),
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "22",
    "-pix_fmt", "yuv420p",
    ...(audioPath
      ? ["-af", `afade=t=in:d=0.3,afade=t=out:st=${Math.max(0, totalDuration - 0.6).toFixed(2)}:d=0.5,apad`, "-c:a", "aac", "-b:a", "128k", "-map", "0:v:0", "-map", "1:a:0"]
      : ["-an"]),
    "-t", totalDuration.toFixed(2),
    "-movflags", "+faststart",
    outputPath,
  ];

  await new Promise((resolve, reject) => {
    const ff = spawn(ffmpegBin, ffArgs, { stdio: ["pipe", "ignore", "pipe"] });
    let errLog = "";
    ff.stderr.on("data", (c) => {
      errLog += c.toString();
      if (errLog.length > 2000) errLog = errLog.slice(-2000);
    });
    ff.on("error", reject);
    ff.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg failed (${code}): ${errLog.slice(-300)}`));
    });
    (async () => {
      try {
        for (let f = 0; f < totalFrames; f++) {
          const canvas = renderer.render(f / FPS);
          if (!ff.stdin.write(canvas.data())) {
            await new Promise((res) => ff.stdin.once("drain", res));
          }
        }
        ff.stdin.end();
      } catch (err) {
        ff.kill("SIGKILL");
        reject(err);
      }
    })();
  });
}

function formatPresetStatus(preset = {}, prefix = ".", usedCmd = "canvasvid") {
  const bgInfo = preset.bgFile
    ? TEXT.savedPhoto
    : preset.bgUrl
      ? preset.bgUrl
      : preset.bgColors?.length
        ? preset.bgColors.join(" → ")
        : TEXT.autoBackground;
  return fill(TEXT.settings, {
    name: preset.nama || TEXT.useWhatsAppName,
    greeting: preset.sapaan || TEXT.defaultGreeting,
    idText: preset.idText || TEXT.whatsAppNumber,
    badge: preset.badge || TEXT.defaultBadge,
    jpText: preset.jpText || TEXT.defaultJp,
    songTitle: preset.songTitle || TEXT.defaultSongTitle,
    songArtist: preset.songArtist || TEXT.defaultSongArtist,
    spotify: preset.spotifyUrl || TEXT.none,
    theme: preset.theme || TEXT.defaultTheme,
    accent: preset.accent ? fill(TEXT.accentSuffix, { accent: preset.accent }) : "",
    background: bgInfo,
    blur: preset.bgBlur !== undefined ? preset.bgBlur : TEXT.auto,
    character: preset.charFile ? TEXT.savedPhoto : preset.charUrl || TEXT.replyAuto,
    avatar: preset.avatarFile ? TEXT.savedPhoto : preset.avatarUrl || TEXT.whatsAppProfilePhoto,
    removebg: preset.removebg ? TEXT.on : TEXT.off,
    time: preset.jam || TEXT.autoLocalTime,
    date: preset.tanggal || TEXT.today,
    duration: preset.duration || DEFAULT_DURATION,
    prefix, command: usedCmd,
  });
}

async function saveUserAssetImage(userKey, slot, imgMsg, imgType) {
  await fs.mkdir(ASSET_DIR, { recursive: true });
  const rawBuf = await downloadBaileysMedia(imgMsg, imgType || "image");
  const pngBuf = await sharp(rawBuf).rotate().png().toBuffer();
  const filePath = path.join(ASSET_DIR, `${userKey}_${slot}.png`);
  await fs.writeFile(filePath, pngBuf);
  return filePath;
}

async function handleSetSubcommand({ rawArgs, m, quoted, userKey, presets, balas, prefix, usedCmd }) {
  const mKey = rawArgs.match(/^([a-z0-9_]+)(?:\s+([\s\S]+))?$/i);
  if (!mKey) {
    return balas(fill(TEXT.setOptions, { prefix, command: usedCmd }));
  }

  const key = mKey[1].toLowerCase();
  const val = (mKey[2] || "").trim();
  const cur = presets[userKey] || {};
  const isResetVal = /^(auto|default|none|off|remove|reset)$/i.test(val);

  if (key === "reset") {
    delete presets[userKey];
    await savePresets(presets);
    return balas(TEXT.resetDone);
  }

  if (["bg", "background"].includes(key)) {
    if (isResetVal) {
      delete cur.bgUrl; delete cur.bgColors; delete cur.bgFile;
    } else if (quoted.imgMsg && !val) {
      cur.bgFile = await saveUserAssetImage(userKey, "bg", quoted.imgMsg, quoted.imgType);
      delete cur.bgUrl; delete cur.bgColors;
    } else if (/^https?:\/\//i.test(val)) {
      cur.bgUrl = val; delete cur.bgColors; delete cur.bgFile;
    } else {
      const localPath = resolveLocalAssetPath(val);
      if (localPath) {
        cur.bgFile = localPath; delete cur.bgUrl; delete cur.bgColors;
      } else {
        const hex = parseHexList(val);
        if (!hex) return balas(TEXT.bgInvalid);
        cur.bgColors = hex; delete cur.bgUrl; delete cur.bgFile;
      }
    }
  } else if (["char"].includes(key)) {
    if (isResetVal) { delete cur.charUrl; delete cur.charFile; }
    else if (quoted.imgMsg && !val) { cur.charFile = await saveUserAssetImage(userKey, "char", quoted.imgMsg, quoted.imgType); delete cur.charUrl; }
    else if (/^https?:\/\//i.test(val)) { cur.charUrl = val; delete cur.charFile; }
    else return balas(TEXT.charInvalid);
  } else if (["avatar", "pfp", "pp"].includes(key)) {
    if (isResetVal) { delete cur.avatarUrl; delete cur.avatarFile; }
    else if (quoted.imgMsg && !val) { cur.avatarFile = await saveUserAssetImage(userKey, "avatar", quoted.imgMsg, quoted.imgType); delete cur.avatarUrl; }
    else if (/^https?:\/\//i.test(val)) { cur.avatarUrl = val; delete cur.avatarFile; }
    else return balas(TEXT.avatarInvalid);
  } else if (["bento1", "bento2", "bento3"].includes(key)) {
    if (isResetVal) delete cur[key];
    else if (quoted.imgMsg && !val) cur[key] = await saveUserAssetImage(userKey, key, quoted.imgMsg, quoted.imgType);
    else if (/^https?:\/\//i.test(val)) cur[key] = val;
    else return balas(fill(TEXT.bentoInvalid, { key }));
  } else if (["name"].includes(key)) {
    if (isResetVal || !val) delete cur.nama; else cur.nama = val;
  } else if (["greeting"].includes(key)) {
    if (isResetVal || !val) delete cur.sapaan; else cur.sapaan = val;
  } else if (["id", "number"].includes(key)) {
    if (isResetVal || !val) delete cur.idText; else cur.idText = val;
  } else if (key === "badge") {
    if (isResetVal || !val) delete cur.badge; else cur.badge = val;
  } else if (["jp", "katakana"].includes(key)) {
    if (isResetVal || !val) delete cur.jpText; else cur.jpText = val;
  } else if (["song", "music"].includes(key)) {
    if (isResetVal || !val) { delete cur.songTitle; delete cur.songArtist; }
    else { const tmp = {}; parseSongPair(val, tmp); cur.songTitle = tmp.songTitle; if (tmp.songArtist) cur.songArtist = tmp.songArtist; }
  } else if (["title"].includes(key)) {
    if (isResetVal || !val) delete cur.songTitle; else cur.songTitle = val;
  } else if (["artist"].includes(key)) {
    if (isResetVal || !val) delete cur.songArtist; else cur.songArtist = val;
  } else if (["theme"].includes(key)) {
    if (!THEMES[val.toLowerCase()]) return balas(TEXT.themeInvalid);
    cur.theme = val.toLowerCase();
  } else if (["accent", "color"].includes(key)) {
    if (isResetVal) delete cur.accent;
    else {
      const hex = parseHexList(val);
      if (!hex?.[0]) return balas(TEXT.accentInvalid);
      cur.accent = hex[0];
    }
  } else if (["bgblur", "blur"].includes(key)) {
    if (isResetVal) delete cur.bgBlur;
    else {
      const n = Number(val);
      if (Number.isNaN(n)) return balas(TEXT.blurInvalid);
      cur.bgBlur = Math.min(30, Math.max(0, n));
    }
  } else if (["time"].includes(key)) {
    if (isResetVal) delete cur.jam;
    else if (/^\d{1,2}:\d{2}$/.test(val)) cur.jam = val;
    else return balas(TEXT.timeInvalid);
  } else if (["date"].includes(key)) {
    if (isResetVal) delete cur.tanggal;
    else cur.tanggal = val;
  } else if (["duration"].includes(key)) {
    if (isResetVal) delete cur.duration;
    else cur.duration = Math.min(MAX_DURATION, Math.max(3, Number(val) || DEFAULT_DURATION));
  } else if (key === "removebg") {
    cur.removebg = /^(on|true|ya|1|aktif)$/i.test(val);
  } else if (["spotify", "sp"].includes(key)) {
    if (isResetVal) delete cur.spotifyUrl;
    else if (/^https?:\/\//i.test(val)) cur.spotifyUrl = val;
    else return balas(TEXT.spotifyInvalid);
  } else {
    return balas(fill(TEXT.unknownOption, { key, prefix, command: usedCmd }));
  }

  presets[userKey] = cur;
  await savePresets(presets);
  return balas(fill(TEXT.updated, { key, status: formatPresetStatus(cur, prefix, usedCmd) }));
}

async function ambilFotoProfilUser(sock, m) {
  const remote = String(m?.key?.remoteJid || "");
  const candidates = [
    m?.sender,
    m?.key?.participant,
    m?.key?.participantAlt,
    m?.senderPn,
    remote && !remote.endsWith("@g.us") && !remote.endsWith("@newsletter") ? remote : "",
  ].filter(Boolean);

  for (const targetJid of [...new Set(candidates)]) {
    try {
      const pfpUrl = await sock.profilePictureUrl(targetJid, "image");
      if (pfpUrl) {
        const buf = await fetchBuffer(pfpUrl);
        if (buf?.length) return buf;
      }
    } catch {}
  }
  return null;
}

function buatCaptionMenu7({ nama, menuData, prefix = ".", timeZone = "Africa/Accra" }) {
  const namaBot = String(menuData?.botName || brand.name).toUpperCase();
  const categories = menuData?.categories || {};
  const tanggal = new Date().toLocaleDateString("id-ID", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const entries = Object.entries(categories)
    .map(([category, commands]) => [category, Array.isArray(commands) ? commands : []])
    .filter(([, commands]) => commands.length)
    .sort(([a], [b]) => a.localeCompare(b));
  const total = entries.reduce((acc, [, commands]) => acc + commands.length, 0);

  const categoryLines = entries.length > 0
    ? fill(TEXT.menuCategories, {
        rows: entries.map(([k, commands]) => fill(TEXT.menuCategoryRow, {
          category: String(k).toUpperCase(), count: commands.length,
        })).join("\n"),
      })
    : "";
  return fill(TEXT.menuCaption, {
    name: bersihkanTeks(nama) || TEXT.friend,
    botName: namaBot, prefix, date: tanggal,
    totalLine: total > 0 ? fill(TEXT.menuTotal, { total }) : "",
    categories: categoryLines, total,
  });
}

export default {
  name: "canvasvid",
  aliases: ["canvavideo", "animeshowcase", "glassvid"],
  category: "media",
  description: TEXT.description,
  cooldown: 15000,
  execute: async ({ sock, m, jid, body, args, prefix, config, isOwner, menuMode = false, menuData = null, returnVideo = false, canvasOptions = null }) => {
    const p = prefix || config.prefix?.[0] || ".";
    const usedCmd = "canvasvid";
    const isMenu2 = Boolean(menuMode);
    const rawText = String(body || args?.join(" ") || "").trim()
      .replace(new RegExp(`^${p.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&")}\\S+\\s*`, "i"), "")
      .trim();
    const balas = (text) => m.reply(text);
    const quoted = extractQuotedInfo(m);
    const userKey = isMenu2 ? "__menu7__" : getUserKey(m);
    const presets = await loadPresets();

    if (/^(--help|help)$/i.test(rawText)) {
      return balas(fill(TEXT.help, { prefix, command: usedCmd }));
    }

    if (/^(config|status|check|settings)$/i.test(rawText)) {
      return balas(formatPresetStatus(presets[userKey] || {}, prefix, usedCmd));
    }

    if (/^reset$/i.test(rawText)) {
      if (isMenu2 && !isOwner) return balas(TEXT.ownerReset);
      delete presets[userKey];
      await savePresets(presets);
      return balas(fill(TEXT.resetAll, { scope: isMenu2 ? TEXT.menu2Word : TEXT.canvasVidWord }));
    }

    if (/^set(?:\s+|$)/i.test(rawText)) {
      if (isMenu2 && !isOwner) return balas(TEXT.ownerChange);
      return await handleSetSubcommand({
        rawArgs: rawText.replace(/^set\s*/i, ""),
        m,
        quoted,
        userKey,
        presets,
        balas,
        prefix,
        usedCmd,
      });
    }

    const activePreset = isMenu2 ? { ...(presets.__menu2__ || {}), nama: "" } : (presets[userKey] || {});
    const opts = parseOptions(rawText, activePreset);
    if (canvasOptions && typeof canvasOptions === "object") Object.assign(opts, canvasOptions);
    if (!opts.nama) {
      opts.nama = m.pushName || TEXT.userWord;
    }
    if (!opts.idText) {
      const num = String(m.senderPn || m.sender || "").split("@")[0].replace(/\D/g, "");
      opts.idText = num && num.length <= 15 ? num : (config?.namaBot || "VALEN-AI");
    }
    if (isMenu2 && !opts.bgUrl && !opts.bgFile && !opts.bgColors) {
      if (existsSync(DEFAULT_MENU2_BG)) {
        opts.bgFile = DEFAULT_MENU2_BG;
      } else if (config?.fotoMenu) {
        if (/^https?:\/\//i.test(config.fotoMenu)) opts.bgUrl = config.fotoMenu;
        else {
          const localMenu = resolveLocalAssetPath(config.fotoMenu);
          if (localMenu) opts.bgFile = localMenu;
        }
      }
    }

    await m.react("⏳").catch(() => {});

    const id = randomUUID().slice(0, 8);
    await fs.mkdir(TEMP_DIR, { recursive: true });
    const outputPath = path.join(TEMP_DIR, `canvasvid_${id}.mp4`);
    let audioPath = null;
    let audioDir = null;

    const loadRefBuffer = async (ref) => {
      if (!ref) return null;
      if (/^https?:\/\//i.test(ref)) return await fetchBuffer(ref);
      if (existsSync(ref)) return await fs.readFile(ref);
      return null;
    };

    try {
      let charBuf = null;
      let pakaiFallbackChar = false;
      if (opts.charUrl || opts.charFile) {
        charBuf = await loadRefBuffer(opts.charUrl || opts.charFile);
      } else if (quoted.imgMsg) {
        charBuf = await downloadBaileysMedia(quoted.imgMsg, quoted.imgType || "image");
      } else {
        charBuf = await fetchDefaultAnimeChar();
        if (charBuf) pakaiFallbackChar = true;
      }

      if (charBuf && opts.removebg) {
        try {
          const { removeBackground } = await import("@imgly/background-removal-node");
          const pngBuf = await sharp(charBuf).png().toBuffer();
          const blob = new Blob([pngBuf], { type: "image/png" });
          const outBlob = await removeBackground(blob);
          charBuf = Buffer.from(await outBlob.arrayBuffer());
        } catch (err) {
          console.error("[canvasvid removebg]", err?.message || err);
        }
      }

      let bgBuf = null;
      if (opts.bgUrl || opts.bgFile) {
        const rawBg = await loadRefBuffer(opts.bgUrl || opts.bgFile);
        if (rawBg) {
          const blurVal = opts.bgBlur !== null ? opts.bgBlur : 0;
          bgBuf = blurVal > 0
            ? await sharp(rawBg).blur(blurVal).jpeg({ quality: 88 }).toBuffer()
            : rawBg;
        }
      } else if (!opts.bgColors && charBuf && !opts.removebg) {
        const blurVal = opts.bgBlur !== null ? opts.bgBlur : 12;
        bgBuf = blurVal > 0
          ? await sharp(charBuf).blur(blurVal).modulate({ brightness: 0.75, saturation: 1.25 }).jpeg({ quality: 85 }).toBuffer()
          : charBuf;
      }

      let avatarBuf = null;
      if (!isMenu2 && (opts.avatarUrl || opts.avatarFile)) {
        avatarBuf = await loadRefBuffer(opts.avatarUrl || opts.avatarFile);
      } else {
        avatarBuf = await ambilFotoProfilUser(sock, m);
      }

      const charImg = charBuf ? await bufferToLoadableImage(charBuf) : null;
      const bgImg = bgBuf ? await bufferToLoadableImage(bgBuf) : null;
      const avatarImg = avatarBuf ? await bufferToLoadableImage(avatarBuf) : (charImg || bgImg);
      const bento1Buf = await loadRefBuffer(opts.bento1);
      const bento2Buf = await loadRefBuffer(opts.bento2);
      const bento3Buf = await loadRefBuffer(opts.bento3);

      const assets = {
        charImg,
        bgImg,
        avatarImg,
        bento1: bento1Buf ? await bufferToLoadableImage(bento1Buf) : (isMenu2 ? (avatarImg || charImg || bgImg) : (charImg || avatarImg || bgImg)),
        bento2: bento2Buf ? await bufferToLoadableImage(bento2Buf) : (avatarImg || charImg || bgImg),
        bento3: bento3Buf ? await bufferToLoadableImage(bento3Buf) : (bgImg || avatarImg || charImg),
      };

      if (opts.spotifyUrl) {
        const audio = await ytdlpDownload(opts.spotifyUrl, { mode: "audio", tmpRoot: TEMP_DIR });
        audioPath = audio.file;
        audioDir = audio.dir;
      } else if (quoted.audioMsg) {
        const audBuf = await downloadBaileysMedia(quoted.audioMsg, "audio");
        audioPath = path.join(TEMP_DIR, `cv_aud_${id}.ogg`);
        await fs.writeFile(audioPath, audBuf);
      } else if (quoted.vidMsg) {
        const vidBuf = await downloadBaileysMedia(quoted.vidMsg, "video");
        audioPath = path.join(TEMP_DIR, `cv_vid_${id}.mp4`);
        await fs.writeFile(audioPath, vidBuf);
      }

      const baseTheme = THEMES[opts.theme] || THEMES.sakura;
      const theme = opts.accent
        ? {
            ...baseTheme,
            accent: opts.accent,
            accentSoft: opts.accent,
            calBadge: opts.accent,
            petalColors: [opts.accent, "#ffffff", baseTheme.accentSoft, opts.accent],
          }
        : baseTheme;

      const timeZone = opts.timeZone || (isMenu2 ? (process.env.CANVAS_MENU_TIMEZONE || "Africa/Accra") : "Asia/Jakarta");
      const nowInZone = parseCustomDate(opts.tanggal, wallClockDate(timeZone));
      const baseCanvas = await buildStaticBaseLayer(assets, opts, theme, nowInZone);
      const renderer = createVideoRenderer(baseCanvas, assets, opts, theme, opts.duration, nowInZone);

      const kirimSebagaiGif = opts.gifMode !== null ? opts.gifMode : (isMenu2 || !audioPath);
      if (kirimSebagaiGif) audioPath = null;

      await renderCanvasVideo(renderer, opts.duration, audioPath, outputPath);
      const videoBuf = await fs.readFile(outputPath);

      if (returnVideo) {
        await m.react("✅").catch(() => {});
        return { video: videoBuf, gifPlayback: kirimSebagaiGif };
      }

      await sock.sendMessage(
        jid,
        {
          video: videoBuf,
          gifPlayback: kirimSebagaiGif,
          mimetype: "video/mp4",
          caption: isMenu2
            ? buatCaptionMenu7({ nama: opts.nama, menuData, prefix: p, timeZone })
            : fill(TEXT.videoCaption, {
                theme: theme.name,
                name: bersihkanTeks(opts.nama) || TEXT.defaultBadge,
                songTitle: opts.songTitle, songArtist: opts.songArtist,
                tip: pakaiFallbackChar ? TEXT.fallbackTip : "",
              }),
        },
        { quoted: m }
      );
      await m.react("✅").catch(() => {});
    } catch (err) {
      await m.react("❌").catch(() => {});
      return balas(fill(strings.common.failedAction, { action: TEXT.buildAction, error: err?.message || err }));
    } finally {
      await fs.unlink(outputPath).catch(() => {});
      if (audioDir) await cleanupDownload(audioDir);
      else if (audioPath) await fs.unlink(audioPath).catch(() => {});
    }
  },
};
