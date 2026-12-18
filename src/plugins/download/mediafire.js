import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Download a file from MediaFire.',
  invalidUrl: 'Invalid URL!',
  failed: 'Failed to get the download link from the Mediafire page.',
  failed2: 'Failed to get file info.',
  usage: 'Example:\n{prefix}{command} https://www.mediafire.com/file/941xczxhn27qbby/GBWA_V12.25FF-By.SamMods-.apk/file',
  invalidLinkMakeSure: 'Invalid link! Make sure the Mediafire link is correct.',
  nameSizeFileTypeMimeType: '*💌 Name:* {filename}\n*📊 Size:* {sizeReadable}\n*🗂️ FileType :* {filetype}\n*📦 MimeType:* {mimetype}\n*🔐 Privacy:* {privacy}\n*👤 Owner:* {ownerName}',
  failed3: 'Failed to get the file from Mediafire.',
};

const mediaRegex = /https?:\/\/(www\.)?mediafire\.com\/(file|folder)\/(\w+)/;

async function mediafireInfo(url) {
  const match = mediaRegex.exec(url);
  if (!match) throw new Error(TEXT.invalidUrl);
  const id = match[3];
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(20000),
  });
  const html = await response.text();
  const dlMatch = html.match(/<a[^>]*id=["']downloadButton["'][^>]*href=["']([^"']+)["']/i);
  const download = dlMatch && dlMatch[1];
  if (!download) throw new Error(TEXT.failed);
  const infoResponse = await fetch(`https://www.mediafire.com/api/1.5/file/get_info.php?response_format=json&quick_key=${id}`, {
    signal: AbortSignal.timeout(20000),
  });
  const json = await infoResponse.json();
  if (json.response.result !== 'Success') throw new Error(TEXT.failed2);
  const info = json.response.file_info;
  const size = parseInt(info.size, 10);
  const ext = info.filename.split('.').pop();
  return {
    filename: info.filename,
    ext,
    size,
    sizeReadable: formatBytes(size),
    download,
    filetype: info.filetype,
    mimetype: info.mimetype || `application/${ext}`,
    privacy: info.privacy,
    owner_name: info.owner_name,
  };
}

function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export default {
  name: 'mediafire',
  aliases: ['mf'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix, commandName }) => {
    const cmd = commandName || 'mediafire';
    const text = (args || []).join(' ').trim();
    if (!text) {
      return m.reply(fill(TEXT.usage, { prefix: prefix, command: cmd }));
    }
    if (!mediaRegex.test(text)) return m.reply(TEXT.invalidLinkMakeSure);
    try {
      const res = await mediafireInfo(text);
      const caption = fill(TEXT.nameSizeFileTypeMimeType, { filename: res.filename, sizeReadable: res.sizeReadable, filetype: res.filetype, mimetype: res.mimetype, privacy: res.privacy, ownerName: res.owner_name });
      await m.reply(caption);
      await sock.sendMessage(m.from, {
        document: { url: res.download },
        fileName: res.filename,
        mimetype: res.mimetype,
      }, { quoted: m });
    } catch (e) {
      console.error('[mediafire]', e);
      return m.reply(TEXT.failed3);
    }
  },
};
