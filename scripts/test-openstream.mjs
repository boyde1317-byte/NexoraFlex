import assert from 'node:assert/strict';
import openStreamPlugin, {
  buildArchiveSearchUrl,
  buildOpenMediaHtml,
  cleanTitle,
  findOpenMedia,
  getAllowedLicenseName,
} from '../src/plugins/media/openstream.js';

const PD_MARK = 'https://creativecommons.org/publicdomain/mark/1.0/';
const BY_NC = 'https://creativecommons.org/licenses/by-nc/4.0/';

assert.equal(getAllowedLicenseName(PD_MARK), 'Public Domain Mark 1.0');
assert.equal(getAllowedLicenseName('https://creativecommons.org/licenses/by/4.0'), 'CC BY 4.0');
assert.equal(getAllowedLicenseName(BY_NC), null);
assert.equal(getAllowedLicenseName(''), null);

assert.equal(cleanTitle('Anime: A Trip to the Moon!'), 'Anime A Trip to the Moon');
const searchUrl = buildArchiveSearchUrl('A Trip to the Moon');
const searchQuery = searchUrl.searchParams.get('q');
assert.match(searchQuery, /mediatype:movies/);
assert.match(searchQuery, /licenseurl:/);
assert.match(searchQuery, /title:\(A Trip to the Moon\)/);
assert.equal(searchUrl.searchParams.get('output'), 'json');

const html = buildOpenMediaHtml({
  identifier: 'safe-item_1902',
  title: '<script>alert("x")</script> & Film',
  creator: 'Georges Méliès',
  year: '1902',
  licenseUrl: PD_MARK,
});
assert.match(html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt; &amp; Film/);
assert.doesNotMatch(html, /<script>/i);
assert.match(html, /https:\/\/archive\.org\/details\/safe-item_1902/);
assert.match(html, /NEXORA FLEX/);
assert.doesNotMatch(html, /<video\b/i);
assert.throws(() => buildOpenMediaHtml({ identifier: 'bad/id', licenseUrl: PD_MARK }));
assert.throws(() => buildOpenMediaHtml({ identifier: 'safe-item', licenseUrl: BY_NC }));

const calledUrls = [];
const fetchFixture = async (input) => {
  const url = String(input);
  calledUrls.push(url);
  if (url.startsWith('https://archive.org/advancedsearch.php')) {
    return new Response(JSON.stringify({
      response: {
        docs: [
          { identifier: 'unlicensed-item', title: 'Sample Film' },
          { identifier: 'unsafe/item', title: 'Sample Film' },
          { identifier: 'open-item_1930', title: 'Sample Film' },
        ],
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (url === 'https://archive.org/metadata/unlicensed-item') {
    return new Response(JSON.stringify({ metadata: {
      mediatype: 'movies',
      title: 'Sample Film',
      licenseurl: BY_NC,
    } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (url === 'https://archive.org/metadata/open-item_1930') {
    return new Response(JSON.stringify({ metadata: {
      mediatype: 'movies',
      title: 'Sample Film',
      creator: 'Open Film Studio',
      year: '1930',
      licenseurl: PD_MARK,
    } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  throw new Error(`Unexpected URL: ${url}`);
};

const item = await findOpenMedia('Sample Film', fetchFixture);
assert.equal(item?.identifier, 'open-item_1930');
assert.equal(item?.licenseName, 'Public Domain Mark 1.0');
assert.equal(item?.archiveUrl, 'https://archive.org/details/open-item_1930');
assert.equal(calledUrls.some((url) => url.includes('unsafe%2Fitem')), false);
assert.equal(calledUrls.length, 3);

// Exercise the command's actual rich-card path without a WhatsApp connection.
const integrationCalls = [];
const integrationFetch = async (input) => {
  const url = String(input);
  integrationCalls.push(url);
  if (url.startsWith('https://archive.org/advancedsearch.php')) {
    return new Response(JSON.stringify({
      response: { docs: [{ identifier: 'integration-item', title: 'Integration Film' }] },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (url === 'https://archive.org/metadata/integration-item') {
    return new Response(JSON.stringify({ metadata: {
      mediatype: 'movies',
      title: 'Integration Film',
      licenseurl: PD_MARK,
    } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  throw new Error(`Unexpected URL: ${url}`);
};

const rendered = { placeholder: '', title: '', html: '', edit: null, messages: [] };
const sock = {
  async sendAIRich(_chat, render) {
    render({ addText: (text) => { rendered.placeholder = text; } });
    return { key: { id: 'placeholder-id' } };
  },
  builders: {
    AIRich: class {
      setTitle(title) { rendered.title = title; return this; }
      addSection(section) { rendered.html = section.view_model.primitive.payload; return this; }
      async sendEdit(chat, id) { rendered.edit = { chat, id }; }
    },
  },
  async sendMessage(chat, message) { rendered.messages.push({ chat, message }); },
};
const oldFetch = globalThis.fetch;
try {
  globalThis.fetch = integrationFetch;
  await openStreamPlugin.execute({
    sock,
    m: { chat: 'test@s.whatsapp.net', key: { remoteJid: 'test@s.whatsapp.net', id: 'quoted-id' } },
    args: ['Integration', 'Film'],
    prefix: '.',
  });
} finally {
  globalThis.fetch = oldFetch;
}
assert.equal(rendered.placeholder, 'Finding open-license media…');
assert.equal(rendered.title, 'NEXORA • OPEN MEDIA');
assert.equal(rendered.edit?.id, 'placeholder-id');
assert.match(rendered.html, /https:\/\/archive\.org\/details\/integration-item/);
assert.equal(rendered.messages.length, 0);
assert.equal(integrationCalls.length, 2);

console.log('Open-media tests passed: license filtering, metadata verification, HTML escaping, and Rich HTML send/edit.');
