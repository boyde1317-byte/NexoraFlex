import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Screenshot a website.',
  usage: 'Example: {prefix}ssweb2 https://example.com',
  failed: 'Could not start the screenshot session. Please try again.',
  statusWasNotSuccessful: 'The screenshot service did not accept that link.',
  urlParamMustNot: 'Enter a website link first.',
};

export default {
  name: 'ssweb2',
  aliases: [],
  category: 'web',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    try {
      if (!args[0]) throw new Error(fill(TEXT.usage, { prefix: p }));
      const buff = await ssweb.capture(args[0]);
      await sock.sendMessage(m.from, { image: buff }, { quoted: m });
    } catch (e) {
      await m.reply(e.message);
    }
  },
};

const ssweb = {
  _static: Object.freeze({
    baseUrl: 'https://www.screenshotmachine.com',
    baseHeaders: { 'content-encoding': 'zstd' },
    maxOutputLength: 200,
  }),
  pretyError(string) {
    if (!string) return '(empty message)';
    let message = '';
    try {
      message = JSON.stringify(string, null, 2);
    } catch {
      message = string;
    }
    return message.length >= this._static.maxOutputLength ? message.substring(0, this._static.maxOutputLength) + ' [trimmed]' : message;
  },
  async getCookie() {
    const r = await fetch(this._static.baseUrl, { headers: this._static.baseHeaders });
    if (!r.ok) throw Error(`${r.status} ${r.statusText} ${this.pretyError(await r.text())}`);
    const cookie =
      r.headers
        .get('set-cookie')
        ?.split(',')
        .map((v) => v.split(';')[0])
        .join('; ') || '';
    if (!cookie) throw Error(TEXT.failed);
    return { cookie };
  },
  async getBuffer(reqObj, cookie) {
    if (reqObj.status !== 'success') throw Error(TEXT.statusWasNotSuccessful);
    const { link } = reqObj;
    const r = await fetch(this._static.baseUrl + '/' + link, { headers: { cookie } });
    if (!r.ok) throw Error(`${r.status} ${r.statusText} ${this.pretyError(await r.text())}`);
    const ab = await r.arrayBuffer();
    return { buffer: Buffer.from(ab) };
  },
  async req(url, cookie) {
    const headers = {
      cookie,
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      ...this._static.baseHeaders,
    };
    const r = await fetch(this._static.baseUrl + '/capture.php', {
      headers,
      body: 'url=' + encodeURIComponent(url) + '&device=desktop&cacheLimit=0',
      method: 'POST',
    });
    if (!r.ok) throw Error(`${r.status} ${r.statusText} ${this.pretyError(await r.text())}`);
    const reqObj = await r.json();
    return { reqObj };
  },
  async capture(url) {
    if (!url) throw Error(TEXT.urlParamMustNot);
    const { cookie } = await this.getCookie();
    const { reqObj } = await this.req(url, cookie);
    const { buffer } = await this.getBuffer(reqObj, cookie);
    return buffer;
  },
};
