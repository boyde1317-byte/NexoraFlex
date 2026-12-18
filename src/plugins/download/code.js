import { withReactionStatus } from '../../lib/cosmetics.js';
import { pullCode, findInCodebase } from '../../lib/codePull.js';
import { uploadToMediaFire } from '../../lib/mediafireUpload.js';
import { uploadToCatbox } from '../../lib/catboxUpload.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Download a repository/archive as a ZIP or upload it to Catbox/MediaFire (owner only).',
  usage: 'Usage: `{prefix}pull <url> [file] [--catbox|--mediafire]`\n\n`{prefix}pull github.com/user/repo` — sends the repository ZIP\n`{prefix}pull github.com/user/repo --mediafire` — uploads the ZIP and returns its MediaFire link (owner only)\n`{prefix}pull github.com/user/repo --catbox` — uploads the ZIP and returns its Catbox link (owner only; no credentials required)\n`{prefix}pull <zip-or-mediafire-url>` — sends the archive\n`{prefix}pull <url> <filename>` — sends one file from the archive\n\nA direct file URL (js/json/txt/...) is sent as a document. Catbox uploads are anonymous by default; MediaFire requires configured API credentials.',
  pullCodeTitle: 'PULL CODE',
  chooseOneUploadDestination: 'Choose one upload destination: --catbox or --mediafire.',
  theUploadOptionIs: 'The {targetName} upload option is restricted to the NEXORA owner.',
  mdUploadFile: '*NEXORA MD | {targetName} Upload*\nFile: {filename}\n{uploadedUrl}',
  tryALongerUnique: ' (try a longer, unique part of the path)',
  noFileMatchingIn: 'No file matching `{wanted}` in this codebase{tip}. Re-run `{prefix}pull {url}` to download the archive.',
  matchedSeveralFilesSending: 'Matched several files — sending `{path}`. Also possible:\n{allMatches}',
  failed: '{targetName} upload failed: {reason}',
  unknownError: 'Unknown error',
};

// extension → mimetype for the common file types we hand back
const MIME = {
  js: 'text/javascript', mjs: 'text/javascript', json: 'application/json',
  ts: 'text/plain', md: 'text/markdown', txt: 'text/plain', html: 'text/html',
  css: 'text/css', py: 'text/plain', sh: 'text/plain', yml: 'text/plain',
  yaml: 'text/plain', xml: 'application/xml', zip: 'application/zip',
  gz: 'application/gzip', tgz: 'application/gzip', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  pdf: 'application/pdf', mp4: 'video/mp4', mp3: 'audio/mpeg',
};

const safeFilename = (name) =>
  (name || 'download').replace(/[\\/:*?"<>|]/g, '_').slice(0, 100) || 'download';

const mimeFor = (name) => MIME[name.split('.').pop()?.toLowerCase()] || 'application/octet-stream';

export default {
  name: 'pull',
  aliases: ['codebase', 'srcpull'],
  category: 'download',
  description: TEXT.description,
  cooldown: 10000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const usage = async () => await m.reply.info(
      fill(TEXT.usage, { prefix: p }),
      TEXT.pullCodeTitle
    );

    const mediafireMode = args.some((arg) => /^--mediafire$/i.test(arg));
    const catboxMode = args.some((arg) => /^--catbox$/i.test(arg));
    const uploadMode = mediafireMode || catboxMode;
    const targetName = catboxMode ? 'Catbox' : 'MediaFire';
    if (mediafireMode && catboxMode) {
      return await m.reply.warn(TEXT.chooseOneUploadDestination);
    }
    const pullArgs = args.filter((arg) => !/^--(?:mediafire|catbox)$/i.test(arg));
    if (!pullArgs[0]) return usage();
    if (uploadMode && !m.isOwner) {
      return await m.reply.warn(fill(TEXT.theUploadOptionIs, { targetName: targetName }));
    }

    const url = pullArgs[0];
    const wanted = pullArgs.slice(1).join(' ').trim() || null;

    const uploadAndReply = async (buffer, filename) => {
      const uploaded = catboxMode
        ? await uploadToCatbox(Buffer.from(buffer), filename, mimeFor(filename))
        : await uploadToMediaFire(Buffer.from(buffer), filename);
      await m.reply(fill(TEXT.mdUploadFile, { targetName: targetName, filename: uploaded.filename, uploadedUrl: uploaded.url }));
    };

    try {
      await withReactionStatus(m, async () => {
      const result = await pullCode(url);

      // Single-file URL: send the downloaded file directly.
      if (result.kind === 'file') {
        const name = safeFilename(result.name);
        if (uploadMode) return await uploadAndReply(result.buf, name);
        await sock.sendMessage(m.from, {
          document: Buffer.from(result.buf),
          fileName: name,
          mimetype: mimeFor(name),
        }, { quoted: m });
        return;
      }

      // A requested path keeps the convenient single-file extraction behavior.
      if (wanted) {
        const hit = findInCodebase(result.files, wanted);
        if (!hit) {
          const tip = wanted.length > 3 ? '' : TEXT.tryALongerUnique;
          return await m.reply.error(fill(TEXT.noFileMatchingIn, { wanted: wanted, tip: tip, prefix: p, url: url }), TEXT.pullCodeTitle);
        }
        const [path, data, allMatches] = hit;
        if (allMatches && allMatches.length > 1) {
          await m.reply(fill(TEXT.matchedSeveralFilesSending, { path: path, allMatches: allMatches.slice(1, 6).map((candidate) => `• \`${candidate}\``).join('\n') }));
        }
        const name = safeFilename(path.split('/').pop());
        if (uploadMode) return await uploadAndReply(data, name);
        await sock.sendMessage(m.from, {
          document: Buffer.from(data),
          fileName: name,
          mimetype: mimeFor(name),
        }, { quoted: m });
        return;
      }

      // No path requested: return the original repository/archive as an attachment.
      const name = safeFilename(result.archiveName || `${result.name}.zip`);
      if (uploadMode) return await uploadAndReply(result.archiveBuffer, name);
      await sock.sendMessage(m.from, {
        document: Buffer.from(result.archiveBuffer),
        fileName: name,
        mimetype: mimeFor(name),
      }, { quoted: m });
      });
    } catch (error) {
      if (!uploadMode) throw error;
      const reason = String(error?.message || TEXT.unknownError).slice(0, 350);
      return await m.reply.error(fill(TEXT.failed, { targetName: targetName, reason: reason }), `${targetName.toUpperCase()} UPLOAD`);
    }
  },
};
