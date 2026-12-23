# Changelog

All notable changes to **NEXORA MD** are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- `.ping poll`: ping results as a prefilled poll-results card — latency,
  API ping, RAM % and uptime minutes as the vote counts. Falls back to
  classic text ping if the poll send fails.
- `.testpollresult` (owner-only): render-test for prefilled poll results
  (`pollResultSnapshotMessage`, votes already filled in). Add `quiz` for
  the V3 quiz variant.

### Changed
- Sticker reactions replace emoji reactions everywhere: any bot reaction
  (command lifecycle, plugin reacts) now annotates a random saved
  `.rstc` sticker on the message, replacing the previous auto sticker
  instead of stacking. Emoji is only the fallback when no sticker is
  saved or the annotation fails; clearing a reaction removes the auto
  sticker too.
- `.dl` YouTube: if audio is sent instead of video it now says so —
  no more silent audio swap.
- `.ytmp4` / `.dl` large videos: the 64 MB cap was ours, not the
  hosts' — removed. Videos stream to a temp file (no whole-file RAM
  buffer) at best ≤720p quality; the 480/360/240p ladder now runs
  only when a host or the disk itself rejects the size. The 48 MB
  audio cap is gone too.
- `.translate` now replies casually: plain text quoting the original
  message, translation only — no rich card, buttons, header or
  progress message.
- `.translate` is now AI-first: the AI detects the source language and
  translates to English by default (`.translate to spanish`,
  `.translate french <text>` still work). Google Translate is now only
  the fallback when AI fails or is not configured. Quoted messages are
  read the way `.ai` sees them (text + image/video/document captions) —
  quoted translation previously read a field the serializer never sets.
- `.antispam on/off/status` card: short friendly text and exactly one
  button (the toggle back). No long explanation, no extra buttons.
- `.ping` now defaults to the poll-results card (bare `.ping` = poll).
  Explicit styles unchanged: `.ping html`, `.ping card`, `.ping full`,
  `.ping text`. Poll failure still falls back to classic text ping.
  Poll style sends only the card — no "Calculating latency..."
  placeholder; latency is measured from the command message timestamp.
- Smart anti-spam anticrash rules from static crash-pack analysis:
  forwardingScore, impossible location coordinates, giant thumbnails,
  absurd payment amounts, fake mention arrays, poll/vcard/stickerPack/
  button overflow and deep viewOnce/quoted wrapper nesting are now
  malformed clear cases (delete from the start, report, block/kick).
  A fake quoted participant counts only combined with another anomaly,
  never alone.
- Smart anti-spam hardened against malformed/crash messages: virtex is
  now scanned in every text field (captions, quoted, buttons, poll
  options), raw message shape is checked (absurd nesting, huge
  mention/option arrays, impossible media numbers), repeated
  stickers/media count as duplicate spam, and single-emoji repeats
  flag at 6x. Same enforcement: delete from the start, report,
  block/kick.
- Smart anti-spam: per-sender detection only (a busy group never triggers
  it). Flood waves (8+ msgs/10s or repeated waves), duplicate spam (same
  text 4x) and virtex are deleted from the start of the wave, reported to
  WhatsApp, and the sender kicked — even if admin (`.antispam` toggle).
  Private chats are always protected: clear spam/virtex is reported and
  the sender blocked. Fast human typing only earns a strike.
- `.antibot`: bot menu walls (long decorated menu blocks / command lists)
  are now deleted on sight with no strike or kick. Bot-style names and
  foreign-command streaks (3 in 5 minutes) still earn strikes toward
  removal, and admins stay fully exempt so they can use bots in the group
  (whitelist a separate bot account an admin owns).
### Changed
- Simplified strings: common bot text now lives in plain English in
  `config/strings.js` (one string per key, `{placeholder}` values), and each
  plugin keeps its own wording in a `TEXT` block at the top of the file, so
  wording can be edited without touching logic. Brand display text is
  generated from the plain name/creator in `config/brand.js`. Fixed the
  missing English `private_mode` message (English chats previously got a
  wrong fallback reply).
- Reduced `src/lib` from 112 files to 51 by merging tiny/cluster helpers
  into domain modules (`text.js`, `ai.js`, `cards.js`, `stickers.js`,
  `media.js`, `guard.js`, `services.js`, and similar) and moving the rich
  probe/sniffer kits to `src/tools/`. Pure moves: exports and behavior
  unchanged, big protocol files (`waUtils`, `interactiveKit`, `NIXCODE`,
  `downloader`) kept separate.
- Hand-built native-flow buttons from `.test2` now have shared helpers in
  `src/lib/nativeButtons.js` (exact same wire payloads; `.test2` still
  relays its card by hand). `mixedCard` URL buttons now open as an
  in-app webview instead of `cta_url`, except WhatsApp links
  (wa.me/channel/invite) and explicit `useWebview: false`.
- `.mixedcard` (alias `.testmixedcard`, owner-only) test card sending one
  `mixedCard` with action, url/webview, WhatsApp-link, copy, call,
  reminder, and external-url buttons.
- Reverted `mixedCard` URL buttons to declarative `cta_url`: the
  hand-built `open_webview` conversion stopped production cards (`.play`
  follow-up and other replies) painting on device, though the
  `.mixedcard` test card itself painted. Explicit `kind: 'webview'`
  remains available per caller.
- `mixedCard` is now fully hand-built: every button is a `nativeButtons`
  payload and the card relays via `sendInteractive`, never through the
  fork's declarative native-flow map. URL buttons open as webview again
  (except WhatsApp links / `useWebview: false`, which stay hand-built
  `cta_url`).
- `mixedCard` relay now matches `.test2` exactly (direct
  `sock.relayMessage`, titled header, `messageVersion: 1`, expiration
  context/attributes, biz node, no persona quote); the `sendInteractive`
  route did not paint on device.
- `mixedCard` webview solved: raw `open_webview` passthrough inside a
  declarative card drops the whole message (`.webviewtest` at 2 and 3
  buttons), but the fork's declarative `useWebview: true` flag paints
  and opens in-app (device-proven). `kind: 'webview'` and ordinary
  `kind: 'url'` buttons now use it; WhatsApp links and
  `useWebview: false` stay plain `cta_url`. Hand-built test cards keep
  real `open_webview`.
- `mixedCard` reverted to the old declarative card (`_send` /
  `sendNativeFlow`, `cta_url` URL buttons, persona quote); the hand-built
  relay versions did not paint on device.
- `.remind` confirmation now relays its `cta_reminder` button hand-built
  like `.test2`/`.reminder` (shared `nativeButtons` helper); routing it
  through `mixedCard` sent bare text with no button on device.

### Added
- Cerebras fallback for `.ai`: when Groq fails (e.g. rate-limited) and
  `CEREBRAS_API_KEY` is set, the shared AI client automatically retries on
  Cerebras with the same gpt-oss-120b model (mapped from
  `openai/gpt-oss-120b`). Groq stays primary; without the key nothing
  changes.
- `.ov` (aliases `.openverse`, `.ovimg`) searches Openverse for free
  openly-licensed images; `.ov audio <query>` searches free audio. Results
  carry title, creator, and license attribution, with a More-results button
  paging through matches. Works anonymously; optional
  `OPENVERSE_CLIENT_ID` / `OPENVERSE_CLIENT_SECRET` env vars raise the
  rate limits via OAuth client credentials.
- YouTube search commands (`.play`, `.ytmp4`, `.play2`, `.play3`, `.yt`, and
  `.yts2`) now use the maintained Node-native `youtubei.js` client first,
  with the hosted search route retained only as an outage fallback. Direct
  audio/video downloads still use the media extractor because `youtubei.js`
  is a search/metadata client, not a WhatsApp-ready transcoding pipeline.
- `.dl` follows the same YouTube discovery path, and `.np` now resolves text
  queries with YouTube.js before downloading the selected URL. `.tt` already
  uses the dedicated TikTok extraction route and does not invoke `yt-dlp`.
- `.quotelab retry` resends the 13 round-1 blank quote types (plus `list`,
  which fell between screenshots) with richer proto shapes: invoice note +
  attachment thumbnail, video scheduled call, bcall master key, full event
  invite fields, spoiler/group-status wrapping an image, status-quoted text
  with the original status key, payment reminder/split with amounts and
  participants, and timestamps on reaction/pin/keep. Round 1 painted 17 of
  31 types on-device.
- `.quotelab` (alias `.qlab`, owner-only) render-tests 31 untested
  quoted-message types (invoice, album, scheduled call, bcall, lottie
  sticker, spoiler, question, interactive/list/buttons as quotes, reaction,
  pin, template, payments, view-once/ephemeral wrappers, poll v2, and more).
  Each probe relays `extendedTextMessage` by hand with the type inside
  `contextInfo.quotedMessage`, since `sendMessage({ quoted })` drops types
  Baileys' `getContentType()` does not know. `.quotelab list | all | <name>`.
- `.testcallquote` (alias `.callquote`, owner-only) render-tests a fake
  `callLogMesssage` quoted context — the triple-s spelling is the actual
  WhatsApp proto field. It relays `extendedTextMessage` by hand with the
  call-log shape inside `contextInfo.quotedMessage`, because
  `sock.sendMessage({ quoted })` runs the quote through Baileys'
  `getContentType()`, which does not know `callLogMesssage` and silently
  replaces the quoted message with `{}`.

### Fixed
- `.shinigami` moved off `api.shngm.io`, which now answers 502 on every path
  (root included), onto MangaDex's public API. Search, the title card, the
  chapter picker and page delivery all work again: chapters are read in one wide
  feed and paged in memory (the feed's first rows can be entirely official
  chapters with no pages here), English is preferred only when it actually has
  readable chapters, official/external chapters stay in the picker and open their
  source instead of failing, and pages come from the at-home server as
  data-saver images, downscaled with sharp only when they are actually large.

### Added
- Menu 8 `a2uiWidget` (`.setmenu 8`): the A2UI card built as ONE inline
  `createSurface` with its components inside, handed to
  `interactiveMessage.bloksWidget` as `type: 'im_a2ui'`. The split
  createSurface + updateComponents shape paints blank on clients that only read
  createSurface, which is what the inline form avoids. The tree is validated by
  `buildA2ui` before sending (a rejected surface becomes the readable text card
  instead of an invisible widget), the body carries the zero-width space with
  the copy in the grey footer, and `fallback` is a full menu: brand line,
  counts, one row per category, drill-in hints.

### Fixed
- `.play3` and `.dl` no longer look like a broken yt-dlp. `.play3` resolved
  audio through a chain of hosted extractors (ytdlpyton, savetube, ytdown) with
  no yt-dlp attempt at all, and `.dl`'s YouTube audio branch went straight to
  the hosted mp3 route. Both now run `youtubeAudioBuffer` / `youtubeVideoBuffer`
  first — the self-hosted yt-dlp that is already in the image — and keep the
  hosted resolvers only as fallbacks. Verified in the running container: search
  returns results and yt-dlp produces a 3.8MB mp3 for a query.

### Added
- `.label` (aliases `.tag`, `.setlabel`) sets the bot's own group member tag:
  a protocol message of type `GROUP_MEMBER_LABEL_CHANGE` carrying
  `memberLabel`, relayed with the `meta` node (`appdata: member_tag`, reason
  `user_update` or `user_delete` when clearing). Owner-only and group-only,
  strips links and symbols, caps at 30 characters, and refuses a badge-only
  request instead of wiping the tag. The admin badge is `showAdminBadge`, which
  the pinned Baileys proto does not define, so the command sets the tag and
  says the badge needs a newer proto.

### Added
- `.fotolive` (alias `.livephoto`) turns a video into a Live Photo: the first
  frame goes out as an image with `pairedMediaType: 5`, then the video follows
  with `pairedMediaType: 6` and a `messageAssociation` of type 12 pointing at
  that image's key, so clients that understand the pair paint one moving tile
  while everything else shows a photo then a video. Works from a quoted video
  or a video caption, extracts the frame with ffmpeg, and refuses anything over
  WhatsApp's 16MB video ceiling.

### Added
- `.gemini` (`gweb`, `askgemini`) — Gemini through the public web endpoint, no
  API key: anonymous bootstrap cookies plus `cfb2h` / `FdrFJe`, the
  StreamGenerate payload, and a per-chat thread so follow-ups continue the same
  conversation. `src/lib/geminiWeb.js` keeps the pasted client's contract
  (`geminiChat` → `{ status, response, sessionId }`) and adds what a command
  needs: a 45s timeout on every request, and one automatic re-bootstrap when a
  handed-in session expires instead of reporting a dead thread. Not the paid
  API, so Google can throttle or break it; `.ai` on Groq stays the dependable
  path and the error message says so.
- `.animefind` (`animesearch`, `animeinfo`, `mal`) — anime catalogue search,
  airing-now list, genre picks and full records (synopsis, studio, score,
  trailer, MAL link). Ported from the Nekopoi scraper's module shape
  (`latest` / `search` / `category` / `get`) onto AniList's public GraphQL API:
  no adult mirror, no pirate streams or download mirrors, and every query is
  pinned with `isAdult: false` plus a local re-filter. Results cache for five
  minutes and a 429 gets one short retry, since a busy chat can burn the
  ~90/minute budget.

### Added
- `.igrandom` (`igmeme`, `igpost`) — Claudev's Instagram-post meme renderer:
  twelve templates, a brightness/variance probe that finds the empty side of
  the photo, and stretched narrow type. Ported to ESM with no axios, cached
  under `data/igrandom/` on the mounted volume instead of the ephemeral root,
  and the two dead template URLs dropped. Two behaviours the original left
  broken are fixed: a single token longer than a line is split instead of
  running off the frame, and the 20px font floor became 14 so the longest
  allowed caption still fits its zone. Cache-first lookup keeps a reply at
  ~45ms warm, with one template fetched in the background per render so
  variety grows without anyone waiting.

### Changed
- `.brat` draws its art in-process (`src/lib/bratCanvas.js`, @napi-rs/canvas)
  instead of fetching a PNG from a Hugging Face Space, so the command no longer
  dies when that Space sleeps or moves. Same 200-character ceiling, but the
  font now auto-fits and long words break by character instead of spilling off
  the frame, and the text is centred against measured margins rather than
  guessed.

### Removed
- The Indonesian-named commands, along with their Indonesian aliases:
  `.primbon` (`artinama`, `ramalanjodoh`, `zodiak`, `tafsirmimpi`, `nomorhoki`),
  `.cekkhodam` (`cekkodam`, `kodam`, `khodam`), `.ceksifat`, `.gantengcek`
  (`cekganteng`), `.cekresi` (Indonesian courier tracking only), and the
  duplicate `.totalfitur` card (`.totalfeatures` already covers it).
- Indonesian aliases stripped from English commands: `bahasa` on `.language`,
  `berladang` on `.farm`, `drakor` on `.asiabox`, `selengkapnya` on `.readmore`,
  `unduh` on `.pinterest`, `fakeprofil` on `.fakeprofile`, `tesbtn` and
  `tesbtnflow` on `.testmessage`, and `tebak`, `tebakkarakter`, `karakter`,
  `mard`, `mardbiru`, `mared` on `.akinator`.

### Changed
- Commands renamed to English, features untouched: `.cekjarak` → `.distance`,
  `.ceksn` → `.serial`, `.umur` → `.age`, `.transkrip` → `.transcript`,
  `.angka` → `.guessnumber`. `.unregister` now points at `.serial`.
- `.nowplaying` goes back to the media mutation, now with the wire details the
  working cards use: escaped base64 `data`, one submessage per section (TEXT=2
  for text, GRID_IMAGE=1 for the two photos, CODE=5 for the lyrics), the
  `messageDisclaimerText`, `botJid` with `forwardOrigin: 4`, and a jarvis
  passthrough whose content hash matches the mutation entry. The proto has no
  audio submessage type, so the native player can only come from
  `mediaDetailsMetadataList`; images ride as grid submessages instead of further
  entries. The track still falls back to a plain audio message if the relay
  throws.
- `.nowplaying` builds its card with the repo's `AIRich` port
  (`src/lib/NIXCODE.js`) instead of a hand-rolled envelope, because that is the
  shape that paints: sections paired with submessages (TEXT=2, GRID_IMAGE=1,
  CODE=5), `unifiedResponse.data` as base64 of the escaped JSON, a bot jid and
  `forwardOrigin: 4`. The media-mutation envelope it replaces was a capture of
  WhatsApp's own server-side AI card: its entries resolve against Meta's
  internal `jarvis-media://` sandbox, so copying the JSON paints nothing. The
  audio now rides as a normal audio message right after the card, and
  `AIRich.stringifyEscaped()` was added so non-ASCII in the unified response
  travels as `\uXXXX` like the working builds do.

### Fixed
- `.s` / `.sticker` on a quoted sound sticker now produces a sound sticker
  instead of a silent one. The choice between sound and silent was made from
  the live quoted copy alone, and WhatsApp usually hands a quoted sticker back
  with the clip stripped, so the archive (which still had it) was consulted
  only after the decision had already been taken. The lookup by
  `m.quoted.key.id` now happens inside the decision; sticker-ness is read by
  shape rather than by the quoted type, which can arrive as a protocol key; a
  clip whose route is dead is refused in one line instead of quietly falling
  back to a silent sticker; and the plain-sticker path is untouched.
- `.inspect` stayed quiet about two archive risks it should name. A zip holding
  a zip reported nothing, because the nested-container filter dropped entries
  whose extension matched the outer file's own — the commonest nested case
  there is; every nested container counts now. And an entry that resolves
  outside the archive root (`../../etc/passwd`, `/etc/passwd`, `C:/Windows/...`)
  was listed like any other file: it is now flagged `escape` on its row and
  summarised as "N entries escape the archive root", in zip and tar alike.
  Nothing is unpacked either way, so this was never a live hazard for the bot —
  it is the person who extracts the archive next that the listing is for.
- The two new cards relay the exact shape `.alpha` does, because that is the one
  card seen rendering on the owner's device: raw UTF-8 JSON in `unifiedResponse`
  (the base64 pin is gone, still available as an option), a leading markdown
  strip, and a button sheet of html tabs. `.dashboardhtml` became Runtime and
  Traffic tabs instead of a single section.

- A reel card is only ever a *promise* the receiving client keeps or drops: the
  primitive carries a video URL, and the phone fetches and decodes it on its own.
  WhatsApp Desktop, older Android builds and anything that already cached a
  failure for that URL simply do not, so the person who typed the command could
  stare at an empty tile while everyone else in the group watched the reel — and
  the bot hears nothing either way, because a tap on card media produces no
  receipt, no error and no retry. `.testreel` now sends the same bytes as a real
  video message right after the card, which every client plays; `cardonly` keeps
  the card-only form for primitive testing. `.ig` never had this problem: it
  sends real media.
- Long dead waits on a bad day. Every hop of a download command carried its own
  generous timeout and they stacked — four tioo hosts x 12s, then a 60s insget
  exchange, then a 120s video rehost — so a failing command could spin for
  minutes before saying anything. `src/lib/deadline.js` gives the whole command
  one wall-clock budget (45s to resolve a reel, 75s for `.ig`, 90s for
  `.testreel`, all overridable by env) and each hop is clamped to what is left.
  The error now names the stage that ran out ("gave up after 45s — the backup
  extractor was still not done") instead of leaking "The operation was aborted
  due to timeout".
- The Instagram scraper burned two full failover cycles retrying a verdict that
  cannot change: all four tioo hosts share one allowance, so an HTTP 401 is
  final. `getJson` grew `abortOn` and `maxRetries`; `/igdl` now makes one 9s pass
  over the hosts and moves to the backup extractor. `.ig` on a spent quota went
  from 3.4s to 1.5s.

- The reel card rendered as a dead white tile with an x in the corner whenever it
  was handed a *share link* instead of a media file. `.testreel` passed
  `instagram.com/reel/...` straight to `addReels`, which fetched that page,
  uploaded the HTML document as `video/mp4` (nothing checked the bytes), and put
  the resulting WhatsApp-hosted text file in the card. `rehostVideoOnWhatsapp`
  now sniffs the container before uploading and refuses anything that is not
  real video, and `src/lib/reelSource.js` resolves a page link to a direct video
  URL plus thumbnail and creator first. `addReels` also accepts raw bytes
  (`videoBuffer` + `videoMime`), because an extractor with a spent quota can
  hand back the video but no link.
- `.instagramdl` was not a command. The bot answered nothing at all, because an
  unknown command is dropped silently. `igdl`, `instagramdl`, `instadl` and
  `igdownload` all resolve to the same downloader now.
- Instagram downloads died with "the shared scraper is rate-limited (HTTP 401)"
  for most of the day. The tioo `/igdl` allowance is shared across everyone
  using it, and the only fallback was yt-dlp, which is not installed in the
  image. `src/lib/insgetInstagram.js` is a second, independently-quota'd route
  (insget.net: cookie jar + CSRF, tokenised POST per item, buffers back) and
  both `.ig` and the reel resolver fall back to it. It returns bytes rather than
  URLs, which is why `addReels` grew the buffer path above.

- View-once reveal never worked. `.vv` / `.reveal` / `.readonce` and
  `.readviewonce` / `.read` / `.rvo` each carried their own copy of a walker that
  took `Object.keys(node)[0]` as the content type — and a real quoted view-once
  copy lists `messageContextInfo` first (field 35 sorts before the envelope's
  62), so the first key was a protocol key, nothing matched, and every reply to a
  real view-once photo came back "that message is not view-once media". Neither
  copy knew `viewOnceMessageV2Extension`, the envelope current clients send, so
  that shape failed the same way, and both demanded `viewOnce: true` on the inner
  media even when the envelope had already declared it (WhatsApp strips the flag
  together with the URL). Detection is now one module, `src/lib/viewOnce.js`:
  content type comes from the fork's `getContentType()`, all four envelopes plus
  `ephemeralMessage` wrapping are handled, the envelope is authoritative, and a
  plain photo returns null rather than a "found but not view-once" object a
  caller could forget to check. The anti-view-once group rescue in
  `handlers/message.js` uses the same detector, so it also starts working for
  modern payloads.
- View-once download decided on `'url' in media`, which is true for every media
  node now that the fork declares the proto fields on the prototype — so a
  stripped quoted copy passed the check and the fetch went at a null URL.
  `src/lib/viewOnceDownload.js` tests the values (url/directPath AND mediaKey),
  tries the quoted copy only when it can actually be fetched, and otherwise
  downloads the archived original. Covered end to end in the release gate with a
  real AES payload: a stripped quote reveals the exact original bytes.

### Added
- `.nowplaying` (`np`, `nowplay`, `musiccard`) sends a song as the GenAI media
  card: the audio, a drawn cover and a wide "Now Playing" banner are uploaded
  first, then referenced from `messageContextInfo.botMetadata.
  unifiedResponseMutation.mediaDetailsMetadataList`, and the card's own
  sections point at those slots by name ("Audio: …", "Photo: Cover",
  "Photo: Now Playing"), followed by a lyrics sheet in the `code_blocks`
  primitive. Input is a search or YouTube URL, or an audio/voice message that
  is quoted (`Title - Artist` names it). `src/lib/nowPlayingArt.js` draws both
  images with sharp from SVG, coloured from a hash of the title, so no artwork
  API is involved; lyrics come from `getLyrics()` and are optional. On a relay
  failure the song still goes out as a normal audio message plus a text card,
  so a client that will not paint the bubble never costs the track.
- `src/lib/genaiRich.js` grew the media half of that envelope:
  `mediaDetailEntry()` turns an uploaded proto into a mutation entry (id
  derived from the content hash and media key), `primitives.codeBlocks()` is
  the `GenAICodeUXPrimitive` + `code_blocks[]` shape the captures use, and
  `buildBotForwardedEnvelope()` accepts `mediaDetails`, `forwardOrigin`,
  `sharingScore` and a `null` `botJid` / `disclaimer` / `proof` to omit those
  fields. Every default is unchanged, so the existing cards keep their exact
  byte shape.
- Menu style 6, `dashboardSelect` (`.setmenu 6` / `.menu dashboardSelect`), is
  the select-card look: an `interactiveMessage` whose whole copy rides in the
  grey `footer` (body keeps the zero-width space, the dimCard house style), an
  uploaded image header, and a native-flow row of `single_select` + `cta_url` +
  `quick_reply`. The picker carries three sections: a first-step `.verify`
  row, one row per live command category (`N commands` -> `.help <category>`),
  and owner info, with `limited_time_offer`, `bottom_sheet` and
  `tap_target_configuration` in `messageParamsJson`. The header is uploaded at
  runtime through `prepareWAMessageMedia`; the source snippet's hardcoded
  mmg.whatsapp.net signed URL with hand-set media fields would have expired or
  been rejected outright (see the menu2.js note). Counts, bot name, uptime and
  the registered / banned / premium user figures are read live, and the
  greeting name goes through `resolveDisplayIdentity` so a LID is never printed
  as a phone number.
- `.crm3` is a raw-message toolkit now: 17 sub-modes off one command instead of
  a scatter of aliases. `relay`, `forward` and `clone` re-send the payload
  (`clone` strips `forwardingScore`/`isForwarded`/`forwardOrigin` and the empty
  `contextInfo` they leave behind; `forward` keeps a score it already had);
  `show`/`js` send the relay code as a .js and `json` the raw payload as .json;
  `snip` sends the code then relays; `payload` prints the key tree inline and
  `info` only its deepest leaves; `code` prints the relay snippet in the chat;
  `rich` is the copy card. `addfile`/`delfile`/`listfile` keep relay snippets in
  a new `crm3_files` table in the SQLite archive, so a saved code survives a
  restart. `plugin <category/name>` writes a real plugin through `.sfp`'s syntax
  check with media keys revived as Buffers, and `raw` relays a payload straight
  from a quoted .json. `help` lists all of it. `wrap` and `keys` are deliberately
  absent: they read the sender's private metadata.
- `src/lib/crm3Modes.js` holds the pure half of those modes (forwarding strip and
  mark, Buffer-safe clone, key tree, help), so the release gate can check the
  reshapes without a socket. Five new gate checks cover them and round-trip the
  store for real.
- `.inspect` reads the whole long tail now, not just archives and Office files.
  `src/lib/fileFormats.js` maps 164 extensions to a family and has a reader for
  each: images (sharp, with EXIF and SVG script detection), audio and video
  (ffprobe, already in the image), fonts (name table), PE/ELF/Mach-O,
  wasm/class/dex/luac, SQLite (pages, encoding, table names), OLE2 .doc/.xls/
  .ppt, ISO 9660, torrents (bounds-checked bencode), .eml/.ics/.vcf, X.509 and
  PEM bundles, EPUB, and an honest magic + entropy + strings report for
  anything with no reader. A private key now raises a warning instead of
  passing as a certificate.

### Fixed
- The sniff no longer trusts the filename: a `.txt` holding an `MZ` header is
  reported as an executable, and a phone photo with only a mime type recovers
  its extension from that mime type instead of arriving nameless.

- `.inspect` reads a document or archive that was sent to the bot. Archives are
  listed from their central directory, so nothing is unpacked and a zip bomb
  costs nothing; Word, Excel, PowerPoint and PDF give up text, page counts and
  author metadata; executables, macro-enabled files, symlinks, nested containers
  and 200:1 expansion ratios are flagged first. 64 MB read cap, no disk writes,
  nothing executed. Unknown formats say so instead of guessing.

### Fixed
- `sendHtmlCard()` was dropping `fallbackText` before it reached genaiRich, so
  the text sent when a relay fails was empty for every card built on it. It now
  travels through, and cards can opt into an in-bubble submessage fallback.

- `.owner` sends the captured product-card shape: a `GenAIProductItemCardPrimitive`
  with the banner image and `wa.me/moonson3` as its product URL, a
  `GenAIMetadataTextPrimitive` body, and a `GenAIFooterActionPrimitive` CTA. The
  old button card and styled box stay as tiers 2 and 3.
- `primitives.product`, `primitives.metadataText` and `primitives.footerAction`
  in genaiRich, plus optional `submessages` on the envelope so a client that
  cannot paint the card shows the text instead of an empty bubble.

- Country-aware language defaults. The first message a number ever sends stores
  its country and the chat opens in that country's language: `+62` Indonesian,
  `+55`/`+351` Portuguese, `+34`/`+52`/`+54`/`+1809`… Spanish, everything else
  English. `src/lib/countryLanguage.js` carries 199 calling codes (ITU list plus
  the non-English NANP sub-codes) and maps every one of them to a language the
  bot actually has translations for, so a wrong entry costs an English reply
  rather than a broken one. LID contacts are resolved through the fork's
  PN bridge before detection, and an unresolvable number is reported as unknown
  instead of guessed.
- Language precedence is now group choice → personal choice → number →
  bot-wide default → English. The number deliberately sits above the global
  default: a bot with users in three countries has no single right default.
  A stored choice is never overwritten by a dialling code, and detection writes
  once per person.
- `.language` in a DM now works for everyone, not just the owner: it sets that
  person's own language. The owner still sets the bot-wide default, which is now
  only what an undetected number falls back to. The picker shows where the
  current default came from ("Detected from your number: 🇮🇩 Indonesia (+62)").

- `sendHtmlCard()` in `src/lib/htmlCard.js` — one transport for every in-chat
  HTML card (`GenAIaeacdsnwHtmlPrimitive`), so mini-apps stop hand-rolling the
  envelope that makes the sandbox render at all. It carries the pieces a client
  actually checks: a 32-byte `messageSecret` (r18 clients refuse to render the
  webview without one), `botResponseId`, the certificate proof chain,
  `forwardOrigin: 4` and `forwardedAiBotMessageInfo`, plus the submessage text
  every older client falls back to. One document, a tab strip
  (`FOAIDNixelButtonSheets`, each tab its own sandboxed page) or raw sections;
  oversized or empty payloads are rejected before they reach the wire instead of
  failing inside the socket. `NEXORA_RICH_RESPONSE=0` still degrades to text.
- `.dashboardhtml` (owner) — the live dashboard as a card: connection state,
  uptime, commands/aliases, executions and errors, users/premium/banned, groups,
  rss and heap with a meter. Reads the same sources as `/api/health`, so the two
  can never disagree.
- `.htmlmenu` — the menu as a two-tab card (categories, most-used commands), the
  reference caller for the tab path. Public, because it is a menu;
  `.dashboardhtml` stays owner-only.

- `.saudio get` pulls the sound back out of a sound sticker, as an audio file
  (`.saudio vn` for a voice note). This needed a decoder, not an extractor: the
  pinned fork's proto has neither `StickerMessage.audioMessage` (26) nor
  `Message.audioStickerMessage` (134), so an incoming sound sticker decoded to
  `{}` — no type, no audio, invisible to every plugin. `installAudioStickerDecoder()`
  recovers both fields from the raw buffer (a small length-delimited field walker,
  the same runtime-patch pattern as the existing encoder patch) and runs in
  `connection.js` BEFORE the socket is created, so live messages, quoted copies
  and the CRM archive all keep the audio half. Stickers archived before this
  lands already lost theirs; nothing can recover those. A track that only exists
  inside the sticker payload itself (WAVP: an Ogg stream appended to the WebP) is
  sliced at the `OggS` magic as a fallback. Extraction never trims — the 15s
  ceiling belongs to the sticker half, not to playing the original back.
- `.saudio stitch` builds one sound sticker out of two messages: send the sound,
  reply to it with the image, reply to the image with `.saudio` (carrying
  `.saudio` as the image's own caption works too). `src/lib/audioStickerLink.js`
  walks the two hops — image → its `contextInfo.stanzaId` → the sound — and falls
  back to the CRM archive when WhatsApp strips `contextInfo` from the quoted copy,
  the same reason `.vv` needs an archive fallback. The image half is a still
  512px WebP: without `-frames:v 1 -c:v libwebp`, ffmpeg wraps the single frame in
  `ANIM`/`ANMF`, i.e. a one-frame animation that contradicts `isAnimated: false`.
  The sound is trimmed to the same cap as `.saudio` (15s default, `[n]` override).
- Release gate: four checks for view once — every envelope shape plus the
  `messageContextInfo`-first quoted copy, the value-based downloadability test,
  a byte-exact reveal from a stripped quote, and a plain photo refused.
- Release gate: fourteen checks for the sound-sticker paths — both fields on the
  wire exactly once, the wrapper and bare-sticker decodes, the CRM archive
  round-trip, ordinary text/image decodes left untouched, the embedded-Ogg slice,
  the two-hop link (envelopes included), both coders being installed before the
  socket, the patches standing down on a fork that declares the fields, a
  clip-stripped quote still reading as a sound sticker, a blanked audio node not
  counting as downloadable, `.saudio` consulting the archive on an unusable clip,
  and `.saudio` advertising all three modes.

### Fixed
- `.saudio get` / `.saudio stitch` no longer read a real sound sticker as "no
  sound". Three separate faults in the read path: the reader walked one
  hard-coded path (`audioStickerMessage.message.stickerMessage.audioMessage`)
  and missed every other shape WhatsApp uses, including both halves as
  siblings inside the 134 wrapper; extraction never consulted the CRM archive,
  so a quoted copy with the clip stripped read as an ordinary sticker even
  when the archive still had the sound (stitch already had that fallback); and
  all three failures shared one line, so a device report could not be acted
  on. The reader is now shape-based (shallowest sticker and audio node, any
  depth, ordinary media untouched), extraction falls back to the archive by
  stanzaId, and the refusal names which of the three happened with an
  owner-only `_seen:` line mapping the keys that actually arrived.

### Fixed
- The CRM archive was storing every sound sticker **without its audio**. The
  decoder patch ran at boot, but `crmStore.saveMessage()` persists a message
  with `proto.WebMessageInfo.encode()`, which walks the generated *encoders* —
  and `installAudioStickerExtension()` was only ever called lazily from
  `sendSoundStickerParts`. So the archived copy of a sound sticker was saved
  with fields 26/134 dropped, and the archive fallback that `.saudio get` /
  `.saudio stitch` rely on could never find the sound it exists to rescue.
  `connection.js` now installs both coders before the socket is created. This
  is why the previous read-path fix did not help: the lookup was there, the
  data was not.
- `.saudio get` / `vn` now consult the archive when the quoted clip is
  **unusable**, not only when it is absent. A quote that keeps the audio node
  but blanks its `url` / `directPath` / `mediaKey` counted as "has sound" and
  then failed at download time with a misleading "it may have expired"; the
  original was never tried. `isAudioDownloadable()` gates the choice, and a
  download that fails on the quoted copy is retried once against the archive.
- A quoted sound sticker whose clip was stripped now still decodes as a sound
  sticker. The decoder dropped the whole 134 wrapper when the inner sticker
  carried no `audioMessage`, leaving `{}` — no type, no sticker — so `.saudio`
  answered "reply to a sound sticker" instead of looking up the original. The
  wrapper is attached whenever the inner `stickerMessage` decodes.
- Quoted content types are resolved with `getContentType()` instead of
  `Object.keys(...)[0]`, the same trap the main message path already
  documents. A quote carrying `messageContextInfo` was typed
  `messageContextInfo`, so every quoted-media plugin (`.saudio`, `.vv`,
  `.sticker`, `.take`) had to work around it.

### Changed
- The HTML cards now wear the ALPHA chrome. `.htmlmenu` and `.dashboardhtml` draw
  the full-height screen `.alpha` uses — #08090b ground, emerald/amber wash, 36px
  grid mask, brand row, live pill, oversized headline, panel, pressure bar —
  instead of the small floating box they shipped with. The chrome is one
  function, `htmlShell()`, so the next mini-app gets it by passing a body.
- `sendHtmlCard()` is an adapter again, not a second transport. It validates the
  payload (one mode only, non-empty, 96 KB ceiling) and hands the sections and
  tab screens to `src/lib/genaiRich.js`, which owns the only
  `botForwardedMessage` envelope in the repo. The duplicate envelope this
  morning's commit introduced is gone; `dataEncoding: 'base64'` is pinned to the
  layout the games path was proven with, because genaiRich otherwise defaults to
  raw bytes.

- Pinned fork moved to `v0.3.18-r23`, which declares the two sound-sticker
  fields (`StickerMessage.audioMessage` 26, `Message.audioStickerMessage` 134)
  in the proto itself. They were previously added by monkey-patching the
  generated coders at runtime, which only worked for code that went through the
  patched functions: `proto.Message.fromObject()` — the path
  `crmStore.persist()` uses for outgoing messages — silently dropped the audio,
  and `toObject()` / `toJSON()` never showed it. `installAudioStickerDecoder()`
  and `installAudioStickerExtension()` now detect native support and stand
  down, so nothing double-writes the fields on the wire; on an older pin they
  still patch as before. Lockfile regenerated with the new revision (it was
  also missing the `better-sqlite3` tree from its root entry).
- Menu 14 (orderMessage) now quotes its `buildFakeOrderQuote` card on every
  tier, as its header documents — the built quote was previously never used.
- Menu 7 (newsletter) now quotes its `buildFakeNewsletterQuote` card on every
  tier, as its header documents — tiers 1, 3 and 4 previously quoted the audio
  quote or an image quote.
- Menu 20 (product) now quotes a productMessage card built by
  `buildFakeProductQuote` (same catalog-quote shape as buttonsCard: bot name,
  brand description, thumbnail) on every tier, instead of the audio quote or
  an image quote.
- The five card styles (20 product, 14 order, 9 contact, 8 location, 7
  newsletter) no longer lose the whole menu when the banner image cannot be
  fetched: `imageManager.getMenuImage()` is guarded in each, so a CDN failure
  degrades to a text-only card instead of throwing out of the renderer. A new
  check renders all five against a stub socket and asserts each one rides on its
  own card (`productMessage`, `orderMessage`, `contactMessage`,
  `liveLocationMessage`, `newsletterAdminInviteMessage`).
- The card styles now send their own card as a **separate message before** the
  interactive list: contact → `contactMessage`, location → `locationMessage`,
  order → `orderMessage`, product → `productMessage`. The quoted card alone was
  invisible (WhatsApp renders no card preview inside a quote), which is why all
  of them still read as the same pill list on a phone. New bridge senders
  `sendContactCard`, `sendLocationCard` and `sendOrderCard` wrap the fork's
  `contacts` / `location` / `orderText` keys; product reuses `sendProduct`, which
  also stopped turning a `price: 0` into a $1.00 card. Newsletter still needs a
  `channelJid` before it can send its invite.
- Card styles now actually ride on their cards. The waUtils builders were never
  the problem: `.enrich` sends `m.reply(text, { quoted: buildFakeOrderQuote() })`
  and every strip renders, because WhatsApp draws the reply bar from
  `contextInfo.quotedMessage` and does not need a resolvable stanza. The bug was
  `baileysBridge.sendButtonsCard`: it builds the message by hand and relays it,
  so `options.quoted` never reached the wire and contact, order and location lost
  their card silently. New `buildQuotedContextInfo()` folds the builder's key and
  message into `stanzaId` / `participant` / `remoteJid` / `quotedMessage`, the same
  shape `enrichContext.js` uses, so those styles now quote their own card.
  Product already worked through `sendNativeFlow`, which forwards `quoted`.
- The five card menus now send an `interactiveMessage` with CTA rows instead of
  the `buttonsMessage` pill row. `product`, `contact`, `location`, `orderMessage`
  and `newsletter` all send through the new `baileysBridge.sendCtaCard()`, which
  builds body + footer + titled media header and maps each button to `cta_url`,
  `cta_copy`, `cta_call` or `quick_reply` — the CTA layout WhatsApp draws as
  full-width action rows. It accepts pre-built CTA buttons or the old
  `{ text, url | copy | id }` shape, so the styles only had to change sender.
  `sendInteractive` now folds `options.quoted` into `interactiveMessage.contextInfo`,
  so the quoted card strip survives this path too.
- Removed the leftover leading card message from those styles: the quote strip
  already carries the card, so sending it twice just repeated it.
- 15 Akoya-engine games ported in, as one runtime plus configs: `.game` now lists
  22 payloads (dino, chess, mbim, plane, ttc, calc, monitor plus racing, arrow,
  sonic, stickman, geometry, flappy, snake, snake-rimba, tetris, mahjong,
  memory-match, puzzle, angrybirds, mortal, tebakangka). The upstream ships 15
  near-identical ~30 KB documents, each the same 28.6 KB engine with a different
  `window.__GAME` block, so the engine is vendored once (`akoya-runtime.html`)
  and rendered per game from `akoya-games.json`: ~31 KB of source instead of
  ~450 KB, and 10 real mechanics (dodge, runner, snake, pairs, flap, tetrix,
  slide, guess, sling, duel). Accent colours are now applied in the canvas too,
  which the upstream only did in CSS. Both files are pinned in SOURCES.json with
  the private Akoya-MD commit they came from, and a release check fails on an
  unfilled placeholder, an unknown mechanic, or any network call in a payload.
- Menu 21's DM row prints the owner's WhatsApp username (`wa.me/@moonson3`)
  instead of the phone number, so the card no longer exposes the number. The
  username lives in `config/owner.js` as `ownerUsername` (env `OWNER_USERNAME`,
  default `moonson3`), and the release check fails if the card prints a numeric
  wa.me link again.
- New game: 777 Slots (`slots`), a three-reel, one-payline machine on the Akoya
  engine. Middle row pays: three sevens 25x, any triple 8x, two sevens 4x, any
  pair 1.5x, at a 10-credit bet with 100 to start. Credits persist per device,
  a broke player is refilled to 100, and tap or space spins (tapping mid-spin
  snaps it to the result). Registry is now 23 games.
- Menu 24 (`yonoReceipt`) is the YONO BOT receipt card, wired in on request so
  it can be judged on a real device: one interactiveMessage whose only button is
  `review_and_pay`, the full box-drawn command listing in `footer.text`, and the
  command count in the payment account's institution name. Deliberate departures
  from the original: fresh 32-byte messageSecret per message, owner username as
  the beneficiary instead of the phone number, a synthetic BAE5 quote key instead
  of an unresolvable stanza, and a plain-text fallback if the sheet is refused.
  Delete `src/menu/types/yonoMenu.js` and its two lines in `src/menu/index.js` to
  back it out; nothing else depends on it.
- `richSections.js` gained the three primitives the Yono level card uses:
  `addWidget` (GenAIWidgetPrimitive action rows), `addFooterAction`
  (GenAIFooterActionPrimitive) and `addMetadata` (a plain metadata line). That
  card is a rich response, not a Bloks surface: body text, then the action,
  then a closing metadata line, with the bold bot name coming from
  `botMetadata.messageDisclaimerText`.
- New `src/lib/richSections.js`: the AI-bot rich response card (Rem Bot / YONO
  DEV's AIRich, ported). Sections are addressable, so a card can be edited in
  place with `sendEdit()` instead of sending another bubble. Primitives: markdown
  text, code (tokenised), table, follow-up pills, image, search, product, post,
  reel. Same `botForwardedMessage` envelope our html games already prove renders.
- Menu 16 sends that rich card first — markdown intro, category table, six
  follow-up pills, metadata footer — and keeps the native-flow picker as the
  fallback. The BloksWidget surface stays composed and validated for
  `.testa2ui`, but it is not what carries the menu: proto tag 66 is not in
  WhatsApp's proto, which is why the old card arrived empty.
- Root cause of the blank A2UI card, found in ALYA BOT's `level` handler: it
  ships ONE `createSurface` message with the components inline. Ours sent
  `createSurface` then a separate `updateComponents`, so a client that only reads
  createSurface paints an empty surface. `a2uiKit.buildA2uiMessages` gained
  `shape: 'inline'` for that form, and menu 25 (`a2uiWidget`) reproduces the
  ALYA card exactly: `bloksWidget { uuid, type: im_a2ui, data, fallback }` on a
  bare surface id with the a2ui.org basic catalog. Body is the zero-width dim
  body and the copy sits in the footer, per the house style. Menu 16 keeps the
  rich card that is known to paint.
- Menu 25's fallback is now a card, not a command dump. A2UI surfaces only paint
  once the account is on WhatsApp's rollout: tested 19 Nov, the same card fell
  back on the old account and painted on the new one. So `bloksWidget.fallback`
  carries a brand line, command/category counts, one row per category with its
  count, and the two hints (331 chars for 14 categories) instead of the whole
  text menu.
- The CRM is in: `src/lib/crmStore.js` archives every message the bot sends or
  receives (protobuf, base64) plus the raw stanza node, append-only JSONL per chat
  under `data/crm/` with an in-memory index, 4000 messages / 1500 nodes retained.
  No new dependency. `bindCrmStore(sock)` hooks `messages.upsert`, `ws 'CB:message'`
  and wraps `sendMessage`/`relayMessage` once per socket, in `connection.js`.
- Owner-only `src/plugins/owner/crm.js`: `.crm` (reply → ready-to-run relay
  script as .js), `.crm2` (same, inline code card), `.insp` (raw payload + stanza
  tree as .json), `.adn` (just the biz/native-flow nodes), `.lastchat`, `.crmstats`.
- `decryptSecretEnvelope()` recovers edited and deleted messages: WhatsApp sends
  those as `secretEncryptedMessage` (AES-256-GCM, key = HKDF-SHA256 over the
  TARGET message's 32-byte messageSecret with context "Message Edit" / "Event
  Edit" / "Poll Edit"). Since the archive kept that secret, the plaintext is
  recoverable. Covered by `scripts/crm-selftest.mjs`, which builds a real
  MESSAGE_EDIT envelope and asserts recovery.
- Gallery card technique (`src/lib/galleryCard.js`), from Rem Bot's Pinterest
  command: every image is inlined as a base64 data URI into a small HTML viewer
  and shipped as a `GenAIaeacdsnwHtmlPrimitive` in the AI rich response, so the
  card is self-contained and needs no network at render time. Budget enforced
  while collecting (20 images, 500 KB, failures skipped). `.gallery` puts URL
  images or a replied image into it; any plugin can call `sendGalleryCard()`.
- `.sfp` (`src/plugins/owner/sfp.js`), the Rem Bot save-plugin port: reply to
  code with `.sfp media/name.js` and it is written into `src/plugins` after a
  real `node --check` pass. Owner-only, refuses `..` paths, refuses to overwrite
  without `--force`, strips WhatsApp's stray code fences, and points at
  `.reload <name>` to apply. Aliased `.spf` because that is how it gets typed.
- Every menu style now paints its copy grey, menu 21's way. The menu text moves
  out of `interactiveMessage`/`buttonsMessage` body into `footer.text`, which
  WhatsApp renders small and grey, and the body carries a single zero-width space
  so the bubble keeps its size. Long footers were verified on device to render in
  full, so nothing is trimmed.
  - New `src/lib/dimCard.js` (`greyCopy`, `DIM_BODY`): moves copy into the footer,
    keeping any existing footer line below it.
  - `sendInteractive`, `sendCtaCard`, `sendNativeFlow`, `sendButtonsCard` and
    `sendCarousel` accept `dim: true` and do the move themselves, so a style only
    passes the flag. a2uiSurface, commandDirectory and moonsonCard build their own
    proto and call `greyCopy()` directly.
  - Opted in: a2uiSurface, bottomSheet, buttonsCard, carousel, commandDirectory,
    contact, documentInteractive, location, moonsonCard, nativeFlow, newsletter,
    orderMessage, product, richCard. atlasMenu and galaxyMenu already did it.
  - New release check fails any menu style that puts its copy back in the body.
  - commandDirectory's fallback was still sending the full list as an image
    caption; it is now a grey CTA card like the rest, with the image caption kept
    only as the last-resort path.
- `a2uiSurface` now claims id 16 instead of 20: it was registered under the same
  id as `product` and won the key, so `.menu 20` silently rendered the A2UI card
  and the product style was unreachable by number.
### Removed
- Menus 2 (payment), 3 (eventMessage), 10 (media), 11 (reaction) and 12
  (aiDynamic) are gone: unregistered and their type files removed. Owners who
  had one of them active fall back to menu 1, and `.menulist` no longer offers
  them. Note: the `System Stats` buttons in the surviving menus still point at
  `.menu aiDynamic`, which now answers that the style is not found.
### Removed
- Menu 16 (listFallback) is gone: the legacy listMessage menu is unregistered
  and its file removed. Owners who had it active fall back to menu 1, and
  `.menulist` no longer offers it.
### Changed
- Menu 21's card copy is warmer and shorter: the counts line is now just the bot
  name, the pitch is `Just hanging out here. What’s up?`, the owner rows read
  `Made by` / `DM` / `Our channel`, and the hint reads `Need something? Try help
  <section> · menulist`. The picker button reads `Browse sections`, rows read
  `N to explore` with no usage mark, shortcuts carry the count in parentheses,
  and the bar reads `Take a look around` / `Need a little help?`.
- Menu 21's bot name renders in the display style on the footer name line, the
  picker section titles and the bar offer, and the owner-row labels and picker
  button title render in small caps. Greeting, pitch, hint, row text, shortcuts
  and the copy affordance stay plain.
### Changed
- Menu 21 no longer prints the category listing in the card. The numbered index
  and its `+N more in the picker` tail are gone; the picker below the card is the
  only place sections are listed, and it still carries every one of them. The card
  keeps the greeting, the counts line with the pitch, the owner rows and the one
  hint, and it shortened from about 19 lines to 8.
### Changed
- Menu 21's copy is now four blocks with a blank line between them: a greeting, a
  line about the bot, the index, and the owner details as labelled rows.
  - Greeting is time aware, read in `Africa/Accra` rather than the server's clock,
    and names the reader's push name when there is one (`🌆 Good evening, Skyler`).
    Five bands: still up, morning, afternoon, evening, good night.
  - The catch line sits under the counts: `Downloads, AI, media and group control,
    one command away.`
  - Owner details are padded rows, one value per line: `Owner  Moonson`,
    `Chat  wa.me/…` from `config/owner.js`, `Channel  whatsapp.com/channel/…`.
- `buildDimIndex` became `buildMenuCopy`, since it no longer builds only an index,
  and `greetingFor` is exported with an injectable clock so the bands can be
  checked without waiting for the evening.

### Fixed
- Menu 21's index rows were wrapped in single backticks, copied from menu 19's
  footer. WhatsApp paints `footer.text` as plain text, so nothing was formatted:
  every line arrived as a literal backtick in front of the row. The footer now
  goes out bare, `src/menu/types/atlasMenu.js` pads the columns instead of
  wrapping them, and the atlas check asserts no backtick survives anywhere in the
  message.

### Added
- Menu 21 marks the categories it is actually driven through, from the counter the
  dispatcher persists in `db.stats.commandsUsed`. No extra group: the row that is
  already in the index carries the mark (`07 download · 15 commands · Most used`),
  so the picker stays one row per category and a tap still opens a category rather
  than jumping straight into a command. The mark sits in the row because
  `highlight_label` is a section field, and a one-row group per popular category
  would pad the index it is meant to summarise. `src/lib/topCommands.js` does the
  ranking and drops names that no longer resolve, commands with no category, and
  the owner and hidden buckets, so dev probes never mark a public row. With no
  recorded usage no row is marked.
### Changed
- Menu 21's section picker carries `icon: 'REVIEW'`, the thumbs up glyph menu 19
  paints on its review picker. It sits inside the `single_select` params beside the title
  and rows; the client resolves the name, so a name it does not know drops the
  icon silently instead of breaking the card.

### Fixed
- Menu 21 (`atlasMenu`) no longer strands categories. The picker was capped at
  three ten-row blocks, so every section past the 30th was unreachable while the
  footer tail still promised it sat in the picker. The picker now uses the
  client's own ten-block ceiling (100 categories) and the tail counts only the
  rows the picker actually carries, pointing at `help <section>` for the rest.
- Atlas shortcut labels are clamped to 20 characters, the width a `quick_reply`
  button shows, by dropping the count before the name: a long section such as
  `groupmanagement` used to overflow the button at 22 characters.
- Atlas picker rows print a section once: the title keeps the index rank
  (`01 owner`) and the description keeps the count (`63 commands`), instead of
  both lines repeating the same number.

### Added
- `.galaxybar` (`src/plugins/general/galaxybar.js`) and `src/lib/galaxyBar.js`:
  the galaxy bar treated as an empty container rather than fixed copy. Three
  slots (`limited_time_offer`, `bottom_sheet`, `tap_target_configuration`) are
  supplied independently; `buildGalaxyBar()` with no arguments is `{}`, a slot
  object with no keys is dropped, an explicit `''` is kept, and
  `fillGalaxyBar` grows a bar one slot at a time. Variants 1-5 send the
  container alone (empty, then each blank slot, then all three), 6 fills the
  offer, 7 sends the empty bar with a single CTA, and 8 grows from `{}` so the
  fill path can be seen on a device. Every probe rides the menu-19 carrier
  (viewOnce envelope, zero-width body, no footer, no header) so only the bar
  differs. galaxyMenu itself is untouched.
- `.testrich` now carries the same series as its own **Bar Probes** group, so
  the containers can be run next to the rich generators: `barempty`, `baroffer`,
  `barsheet`, `bartap`, `barall`, `barfill`, `barone`, `bargrow`. Both commands
  read the probe list from `src/lib/galaxyBar.js`, and a release check fails the
  build if a probe exists in one place but not the other.

### Added
- **Menu 21 `atlasMenu`** (`src/menu/types/atlasMenu.js`): a menu computed from
  the live registry instead of a hand-written catalogue. Sections are ranked by
  real command count and rendered as an aligned dim index in `footer.text`
  (menu 19's field choice, one backtick per row so columns stay monospace, and a
  zero-width body). The bar is filled with real content: the bot name on the
  channel link with the creator on the copy affordance, one divider between the
  picker and the shortcuts, and a callout teaching `help <section>`. Buttons are
  the multi-button opener pair plus up to six section shortcuts, all routing to
  `.help <section>`; there are no decorative buttons. No prefix is printed
  anywhere in the interface and there is no ASCII rule or box art. Borrowed techniques:
  viewOnce carrier, opener pair, channel pill, banner header. Not borrowed: the
  ASCII frame art, the hand-written info block, the 24-button stack. Menu 19 is
  untouched.
- `config/brand.js`: creator and signature are now **Moonson** (was Aizen), so
  every surface that reads the brand object credits the current owner.

### Fixed
- `.play` / `.ytmp4` extraction. Every keyless source behind them was dead
  (verified live 2026-11-17): the tioo `/youtube` route answers a 20-byte
  `{"status":true}` with no links, loader.to answers `api_key_required`,
  cobalt instances demand a JWT, Piped/Invidious return 403 or a disabled
  endpoint, and YouTube's own innertube player returns zero formats. `yt-dlp`
  (already in the image for Instagram) now leads the chain, ahead of tioo and
  loader.to, and was verified extracting real audio from the live Fly machine
  (itag 251, 400 kB/s, no bot check from the London IP). Video is capped at
  720p and m4a audio is preferred, so a 4K result can never be offered to
  WhatsApp. Failures are now reported per source instead of "both sources are
  down", and the bot check is classified with the exact cookie fix.
- `.play` no longer fetches the stream URL itself. A googlevideo URL is bound to
  the extracting IP and throttled over plain HTTP: a 3.5-minute track stalled
  past 60s from the live machine while yt-dlp pulled the same file at ~90 MiB/s.
  The audio now downloads through yt-dlp, transcodes to mp3 with the ffmpeg in
  the image, and is sent as a finished file, with the hosted route kept as a
  fallback.

### Added
- `src/lib/ytdlp.js`: yt-dlp bridge used by the YouTube downloader. Cookies
  are optional and resolve from `YOUTUBE_COOKIES_B64`, `YOUTUBE_COOKIES` or
  `/app/data/cookies.txt`; the Fly IP does not currently need them.

### Changed
- Style-text beautifying sweep across the remaining untouched strings
  (wording unchanged, typography only): greeting defaults and the
  milestone/promotion/demotion lines speak in native-italic voice; the
  group-join intro and greeting product-card footers use the bold-sans
  display name; the welcome-toggle and owner cards use bold+smallcaps
  field labels; the channel privilege block/caption italicize their
  voice paragraph; one duel voice line matches its card's italic lines.
  The outdated `NEXORA-MD` literal is corrected to `NEXORA MD` in all
  remaining user-facing strings (footers, card titles, fake-quote
  defaults); working URLs, code samples, comments, identifiers and the
  `richTestKit` fixtures are untouched.
- `enrichContext` default source URL now points at the renamed
  NexoraFlex repo instead of the old NEXORA-MD URL.

### Added
- `src/lib/stickerAnnotation.js`: sticker annotation, the technique behind the
  zapo `ReactImg` sample. It is `messageContextInfo.messageAssociation` with
  `associationType: 11` (`STICKER_ANNOTATION` in WAProto — `STATUS_REACTION` is
  18, and a real reaction is `reactionMessage` with no association). Clients
  that support associations paint the sticker on the parent message; others
  show it as a normal sticker. The sticker is resized to 512x512 WebP and
  *uploaded* first (`generateWAMessageContent` + `waUploadToServer`), because
  relaying a bare `url` leaves the client with a grey placeholder — which is
  why the sample never renders. `.mb annotate` demos it on the command message.

### Added
- `messageBuilder` now carries the message-building techniques menu 19
  (`src/menu/types/galaxyMenu.js`) uses, so one builder can express them:
  `.messageParams({...})` (galaxy bar + bottom sheet + tap target),
  `.multiButtonUnlock()` (the `has_multiple_buttons` opener pair that unlocks a
  stack beyond three buttons), `.galaxy(cta, flowId)` (galaxy_message bar),
  `.raw(name, params)` / `.requestContact()` (any other proto button family),
  `.forwarded({ score })` (forward promise + channel pill), `.viewOnce()` (raw
  relay inside a viewOnceMessage carrier) and `.jpegThumb(buffer)`. Cards using
  any of these are relayed as a raw `interactiveMessage` instead of through the
  fork's nativeFlow sugar; plain cards keep the proven sugar path.
- `single_select` accepts button-level `{ icon, multi }` and section
  `highlight_label`, as in menu 19.
- `.mb galaxy` demos the whole menu-19 stack.

### Fixed
- `.start` card copy is English ("Hey there", "Tap below to continue in a
  private chat"), and a release check now fails if Indonesian copy creeps into
  the new card and builder sources.

### Added
- `src/lib/messageBuilder.js` — chain-method message builder, a port of
  KYYDIW's zapo "Message Builder" (MIT © 2026 Ripki Dwi Putra / kyyinfinite,
  github.com/kyyinfinite/kyyinfinite/message.md) re-pointed at our Baileys
  fork. `button()` (quick_reply / cta_url / cta_copy / cta_call /
  single_select / bottom_sheet / limited_time_offer / send_location, header
  title + thumb), `legacyButton()` (buttonsMessage RESPONSE),
  `listMessage()` (legacy list, DMs only) and `airich()` (markdown, pipe
  tables, code cards, tips, suggestions, footer). Each has `.build()` and
  `.send(jid, { quoted })`.
- `.mb` — demo command for the builder: `.mb`, `.mb select`, `.mb legacy`,
  `.mb list`, `.mb ai`.

### Notes
- `.location()` keeps the zapo form: a location *header* above the body with the
  buttons beneath it. The fork's nativeFlow sugar only accepts image/video
  headers, so a location card is relayed as a raw `interactiveMessage`
  (`hasMediaAttachment: false`) and its buttons are converted to nativeFlow
  `{ name, params }`. `.locationButton()` still emits the explicit
  `send_location` button. `.mb location` demos the header.
- `listMessage` refuses in groups where the server rejects it, pointing at
  `.mb select`.

### Added
- `.start` — the "Start chatting" card from the zapo-js bases, in all four wire
  forms so a device can settle which one the reference screenshot uses:
  `.start` (cta_url → wa.me), `.start quick` (native-flow quick_reply),
  `.start legacy` (buttonsMessage RESPONSE, the solid-green rendering) and
  `.start contact` (a real vCard message, where WhatsApp paints its own green
  action bar). Header image comes from the brand banner.

### Added
- The zapo-style green "Start chatting" pill: a native-flow `cta_url` button
  opening `wa.me/<bot>` (chosen over `open_chat`, which the device audit shows
  renders inert). `sendBrandSheet` takes `startChat: true | { label, text }`
  and `.credits` now carries it next to its sheet pill. `.brand` stays on the
  single-pill layout from the proven screenshot.

### Added
- `src/lib/brandSheet.js` — the `.brand` full-screen sheet as a reusable
  builder (`sendBrandSheet` with `sections: [{ heading, lines }]` and named CTA
  presets). `.brand` and `.credits` both render through it, so `.credits` now
  opens the same sheet with a green "Contact Dev" CTA instead of arriving as a
  card with a cosmetic vCard bubble above it.

### Fixed
- Sheets no longer ship `wa.me/000000000000` when `PAIRING_PHONE` /
  `OWNER_NUMBERS` are unset: the contact number resolves from the live
  session's own JID first, then config, and an all-zero value is rejected.
  `.brand`'s group link also falls back to the support group instead of the
  zeroed wa.me URL.

### Changed
- `.ping` defaults to the in-chat HTML server monitor (`GenAIaeacdsnwHtmlPrimitive`
  with live latency / memory / cpu hydrated into the vendored template) instead
  of the product-card monitor. `.ping card` still sends the AIRich system card,
  `.ping text` the classic personality ping, and each style falls through to the
  next when a relay is refused. Footer no longer hardcodes the old author name.

### Added
- `src/lib/brandContact.js` — the green contact bubble from `.brand` as a shared
  helper (`buildBrandContactQuote`). `.credits` now carries it on the VIP card
  (and on its button-card / text tiers), so the reply bar paints the bot's
  contact card above the sheet; `.brand` uses the same helper instead of its
  own inline vCard.

### Added
- Promote and demote announcements arrive as group cards: the alert text is
  sent with a synthetic `groupInviteMessage` as its quoted context
  (`buildFakeGroupInviteQuote`, `inviteCode: 'null'` so no real invite is
  exposed), captioned "🎖️ New group admin" or "📉 Admin removed". The card
  image is the group's own icon, resized to a 320 px JPEG, falling back to the
  brand menu banner so it never ships blank.

### Added
- VIP unified-response cards on the commands that fit: `.stats`, `.about` and
  `.credits` now send the `.vipcard` envelope (product card + markdown + CTA
  shelf + link chips) via `src/lib/vipSurfaces.js`, each falling back to its
  previous card if the envelope fails. Greetings stay on the plain product
  card with the menu banner, as before.

### Added
- Welcome and goodbye greetings can render as a WhatsApp **product card**
  (style 5, now the default): the menu banner as the card image, the greeting
  copy as the description, the group and member number in body and footer.
  Same payload shape `.product` sends, so it renders wherever that does, and
  the @mention still travels in `mentions`. Pick another layout with
  `.setwelcome 1-4`.

- **Menu 20 renders again.** The A2UI route was a dead end: `InteractiveMessage
  .bloksWidget` (proto tag 66) does not exist in WhatsApp's proto — upstream
  WAProto defines header/body/footer plus the shop/collection/nativeFlow/
  carousel oneof and nothing else — so every surface was dropped by the client
  and the card arrived as bare text plus CTAs. Menu 20 now ships a native-flow
  card the client actually paints: brand banner, stats body, a category
  picker (one section per category, a row per command, tap opens
  `.help <category>`) and the three link buttons. The A2UI payload is still
  composed and schema-validated; it is simply not what carries the menu.
- README and `.testa2ui` now say plainly that the widget slot is fork-only
  and that the audit covers payloads, not device rendering.

### Fixed (earlier)
- A2UI surfaces now ship in the v0.9 wire format, which is why the widget
  area stayed empty while the card's own text and CTAs rendered fine. The
  pinned fork wrapped the whole surface in one `createSurface` object with
  `components` inside it; v0.9 allows only `surfaceId`/`catalogId` there
  (`additionalProperties: false`) and expects the tree in a separate
  `updateComponents` message, delivered as a message list. Every audit
  surface and menu 20 now validate against the published v0.9 schema.
- Button actions are wrapped as `{ functionCall: { call, args } }` instead of
  a bare `{ call, args }`, and `ChoicePicker` options carry `label`/`value`
  rather than `id` — both were schema violations that made the client drop
  the surface without an error.
- `.testa2ui probe` now sends the same card in three payload shapes
  (wrapper, raw list, legacy single-object) so the phone can settle which
  shape a client actually accepts.

- A2UI cards were invisible on the phone: menu 20 and every `.testa2ui`
  surface were sent as a widget-only `interactiveMessage`, which relays
  fine and then paints nothing on a client that does not render the
  `BloksWidget` slot — no card, no body, no error in the logs. Every A2UI
  card now ships with at least one native-flow CTA through
  `a2uiKit.a2uiEnvelopeSpec()`, so it renders as a normal interactive card
  (body text plus tappable buttons) and the surface is a pure enhancement
  on top. Menu 20 also carries its links as real buttons now (panel,
  channel, GitHub) instead of only inside the widget.
- `.testa2ui all` no longer fires 18 interactive cards back to back; the
  sweep paces the sends so WhatsApp stops dropping the tail.
- An unpaired main socket no longer retries every minute forever. When the
  main session has no creds (the normal case when numbers are linked
  through the web `/pair` page, which links sessions under
  `session/extras/`), the 408 retry idles at 15 minutes and says why once.
  `MAIN_SESSION_PAIR=true` restores the old behaviour.

### Added
- Level-up and profile styling, same mix as the menus: the level-up
  announcement (image caption, rich card, and plain fallback) speaks
  in the italic voice with dynamic values plain, the no-picture
  header uses the smallcaps treatment, and the card footer drops the
  outdated `NEXORA-MD` name. The `.userinfo` card and the `.profile`
  plain-text fallback use smallcaps field labels (values stay plain,
  wording and alignment unchanged). The rendered rank/level-up card
  footer watermark now reads `NEXORA MD`. Wording is unchanged
  everywhere; the rich table cards and the leaderboard keep their
  plain data rendering on purpose.
- `.testa2ui probe` — sends three variants of the same card (widget +
  buttons, buttons only, plain text) and reports what to conclude from
  which ones show up, so a device-side rendering question can be settled
  from the phone instead of the logs.

- Brand imagery wired in: every visual surface now serves the
  horror-cinematic brand set v2 hosted in this repo (`media/brand/`,
  via jsDelivr) instead of the placeholder art. `ASSET_URLS` points
  the thumbnail and document thumbnail at the obsidian crown logo,
  the menu banner at the rooftop banner, and welcome/goodbye at the
  new greeting art; the greeting defaults and `database/greeting.json`
  match. Menu styles 5-14 in `database/images.json` drop the
  nekos.life hotlinks for the banner, and the menu fallback and
  newsletter fallback thumbnail use it too. Owner overrides
  (`.setwelcomeimage`, `.setmenumedia`) still win over these
  defaults. Unchanged on purpose: the menu-loop video, the `.anime`
  command's nekos.life API, the `.b44` downloader, and the rich-card
  test fixtures.
- One-box unification: every text surface now renders in the single
  slim box shared by the reply frames. The plain-text menu template
  drops its modern/classic/minimal theme borders and the theme
  setting no longer affects it; the bot name renders via
  `brand.display` (a custom bot name stays plain, via the
  `displayName` guard), labels use small caps, the version stays
  plain, and category dividers sit at the wall. The `.credits`
  plain-text card takes the same box and the brand mix (styled name,
  script creator/signature, smallcaps labels) with its wording
  unchanged. The `.menulist` text fallback swaps its thick rules for
  the slim box. Unchanged on purpose: the data table (a grid, not a
  box), `galaxyMenu`, and the inline divider / badge / stat-row /
  progress-bar pieces.
- Remaining menu restyle sweep (15 files): buttonsCard, contact,
  documentInteractive, eventMessage, listFallback, location, media,
  moonsonCard, nativeFlow, newsletter, orderMessage, payment, product,
  reaction, richCard. Same rules as the earlier four: the bot name
  renders via `brand.display` in titles, headers, footers and ad
  replies (a custom bot name stays plain, via the `displayName`
  guard); button and picker labels use small caps; full sentences
  use native italic markup. The shared navigation picker in
  buttonsCard is restyled once and carries to every menu that uses
  it. Kept plain on purpose: catalog/order/product-quote and
  newsletter metadata, vCard contact data, custom `.setfooter`
  footers, command names, counts and other data. `galaxyMenu` is
  intentionally untouched — its Moongod port aesthetic (own fancy
  font, glitch header) is a coherent theme, like the declined
  a2uiSurface; the plain-text menu template is untouched too.
  `config/brand.js` display comment updated to match (menus now
  render display variants through the guard).
- Command directory menu restyle (`src/menu/types/commandDirectory.js`):
  the bot name renders via `brand.display` in the body title and
  footer (a custom bot name stays plain); picker rows use small caps
  category labels instead of title case; the instruction sentence
  moves from small caps to native italic markup. Stat lines, card
  title/subtitle, picker button, quick actions and row descriptions
  are unchanged; the now-unused `titleize` import drops (`.help`
  still uses it).
- Carousel menu restyle (`src/menu/types/carousel.js`): the bot name
  renders via `brand.display` in the header, card footers, tier-2
  footer and tier-3 ad reply title (a custom bot name stays plain);
  the two instruction sentences move from small caps to native italic
  markup; category buttons use small caps labels instead of uppercase;
  the tier-3 ad reply body uses small caps labels. Card captions,
  command lists and the tier-2 title are unchanged.
- Bottom sheet menu restyle (`src/menu/types/bottomSheet.js`): the bot
  name renders via `brand.display` in the stat header, footer fallback,
  ad reply title, sheet option title and tier-2 header (a custom bot
  name stays plain); all sheet rows and tier-2 quick replies use small
  caps labels like the AI-Dynamic buttons. The custom footer from
  `.setfooter` is never styled, and stat rows, divider and ad reply
  body are unchanged.
- AI-Dynamic menu restyle (`src/menu/types/aiDynamic.js`): theme titles
  and the bot name render in bold sans via the shared font helper and
  `brand.display` (a custom bot name stays plain); theme names in the
  card footer and Theme badge use small caps like everywhere else.
  Section headers, buttons, stat rows and command names are unchanged.
  Drops the unused `divider` and `buildPillCopyButton` imports.
- Response voice mix in `src/nexora-messages.js`: italic voice for
  confirmations and notices, bold lead word for errors and access
  denials; markup-carrying templates and emoji-led lines stay plain.
  The long success line trims to "Mission accomplished."
- Owner-only commands wrapping the baileys `0.3.18-r22` socket surface:
  usernames (`.checkusername`, `.setusername`, `.finduser`), spam
  reporting (`.reportspam`, `.reportcontact`, `.reportgroup`,
  `.reportuser`, `.reportmessage`) and phone-number registration
  (`.regcode`, `.register`). `.reportgroup` and `.register` require the
  word `confirm`: a successful group report makes the bot leave the
  group, and registration replaces the session identity. Results render
  through AIRich (native table + follow-up pills) with a rich-response
  table card as fallback; the two confirm gates render as action cards
  with one-tap buttons. Usage and error replies stay plain.
- Styled brand display variants (`config/brand.js` `display`): bold-sans
  name, cursive signature, small-caps labels, italic sentences. Plain
  values stay canonical for the pairing page, sticker metadata, menus
  and logs; `.brand`, `.about`, `.credits` and `.version` render the
  display variants, with structured metadata (vCard, contact name,
  booking location) kept plain.

### Changed
- `.inspect` no longer caps what it reports. The listing stopped at 500 entries
  (announced as "listing first 500") and extracted text was clipped at 6000
  characters, so a large archive or a long document got a partial answer that
  looked like a complete one. Both caps are gone from the reader; the only bound
  left is the 64 MB read cap, which is about memory rather than about the
  answer. The card still paints a render budget (200 rows, 4000 characters):
  past that the full listing and the full text go out as `<name>-contents.txt`
  and `<name>-text.txt`, and `.inspect text` sends one message when it fits and
  the whole thing as a file when it does not.

## [2.2.2] — 2026-11-16

Picks up baileys `0.3.18-r22`, which adds three protocol surfaces the fork had
always been missing. Nothing in the bot's own commands changes; the new
capability is available to plugins.

### Changed
- baileys dependency moved from `v0.3.18-r21` to `v0.3.18-r22`.

### Added
- Usernames: `sock.checkUsername`, `setUsername`, `deleteUsername`,
  `getMyUsername`, `getUsernameRecommendations`, `checkAndSetUsername`,
  `findUserByUsername` and `fetchContactUsernames`.
- Reporting: `sock.reportSpam`, `reportContact`, `reportGroup`, `reportUser`
  and `reportMessage`. Reporting tags are captured as messages arrive, so
  `reportSpam()` works on recent messages in a chat.
- Registration: `sock.requestRegistrationCode` and `sock.register` for
  phone-number signup, plus `getBanDetails` for ban-appeal status.

## [2.2.1] — 2026-11-16

The table rule in 2.2.0 was too broad: it also told the model to tabulate
"spec/feature questions about several things", which could push a person or a
place into a grid. The shape now has to match the task.

### Changed

- **Tables are for comparisons only** — the contract allows one when the user is
  comparing 2+ named options or explicitly asks for a table/breakdown, and says
  outright: never table a single subject (a person, place, company, one product,
  a story, an explanation or code). Having many attributes is not a comparison
- **New `profile` shape** — "who is X", "info on X", "tell me about X",
  "explain X", "history of X" get a titled bullet answer (3-5 facts plus one
  line of context) and an explicit no-table rule, with an instruction to say so
  plainly rather than invent facts about a subject it does not know
- The contract now says how to answer non-comparison tasks: person/topic →
  title + bullets, explanation → 2-3 short paragraphs, opinion/recommendation →
  2-4 sentences, enumerable facts → bullets
- `.aiformat` lists the `profile` shape and its example

## [2.2.0] — 2026-11-16

AI replies now use the rich renderer on purpose instead of by accident: the
model is told what WhatsApp can paint, and a comparison question is turned
into a native table instead of a paragraph.

### Added

- **Rich rendering contract** (`src/lib/aiRichFormat.js`) — appended to the AI
  system prompt whenever rich responses are on: one pipe table for comparisons
  (header names the row axis, 2-4 options, max 8 attribute rows, one short
  value per cell, closing `*Verdict:*` line), code in a single tagged fence,
  LaTeX for math, numbered steps, single-asterisk WhatsApp markup, no `#`
  headings. With `NEXORA_RICH_RESPONSE=0` the base prompt ships untouched
- **Per-turn shape detection** — `detectRichIntent()` reads the prompt and
  appends a hard directive only when it applies: "compare X vs Y", "difference
  between", "which is better", "pros and cons" → comparison; "table of" →
  table; "how do I" → steps. A poem or a summary gets no table nudge, so the
  model is never pushed into tabulating prose
- **`.aiformat`** — owner audit: current contract state, which shape a prompt
  maps to, and `test` / `table` / `code` / `math` to send canned AI-shaped
  replies through the real rich path without spending an API call
- Offline checks for the whole layer (10 new assertions in
  `scripts/verify-release.mjs`, 34 total): intent detection, contract gating,
  table parsing edge cases, the built `richResponseMessage` payload and the
  `GenATableUXPrimitive` in its decoded unified response

### Changed

- `aiTextGenerator` builds its system prompt per turn via
  `buildAISystemPrompt()` for chat, code, debug and brainstorm instead of
  sending the bare persona prompt
- `.debug`, `.vision` and `.proofread` now try the rich renderer first and keep
  their existing interactive card as the fallback

### Fixed

- A table-only AI reply used to be anchored with the text "Here is the code:";
  the lead-in now matches what is attached ("Here is the comparison:")
- `**double**` asterisks and `__double__` underscores are folded to WhatsApp
  markup for both paths — they previously reached the device as literal
  characters
- Tables the model emits now survive intact: escaped `\|` cells, tables with no
  outer pipes, `:---:` alignment rows, CRLF line endings, ragged rows padded to
  one width, header-only grids kept as text, and a table split by a blank line
  rejoined into one
- Over-wide or over-long tables are capped (6 columns, 12 rows) with a visible
  note instead of being silently truncated

## [2.1.0] — 2026-11-16

Upgrade release: the pinned fork moves to `#v0.3.18-r21` and NEXORA gains the
full A2UI v0.9 surface layer, plus an offline release gate.

### Added

- **A2UI v0.9 surfaces** (`src/lib/a2uiKit.js`) — the whole 18-component basic
  catalog: layout (`Row`, `Column`, `List`, `Card`, `Tabs`, `Modal`, `Divider`),
  content (`Text`, `Image`, `Icon`, `Video`, `AudioPlayer`), `Button` and the
  input set (`TextField`, `CheckBox`, `ChoicePicker`, `Slider`,
  `DateTimeInput`). Surfaces are composed locally and shipped in
  `InteractiveMessage.bloksWidget`; no Meta Flow or WABA involved
- **Pre-send validation** — every surface is checked against the catalog
  (required props, single `root`, no duplicate ids, no dangling child refs)
  before it leaves the process, with a plain-text fallback. An invalid surface
  used to reach the device and fail as an `A2UIValidationException` with no
  visible error
- **Menu style 20 `.setmenu 20` (`a2uiSurface`)** — native card with banner,
  live stats block and tabs for Categories / Top / Links, plus tap-to-open
  buttons for panel, channel and repo
- **`.testa2ui`** — owner audit: one card per catalog component, `check` to run
  the validation offline, `all` to sweep every surface, `list`, `catalog`
- **`scripts/verify-release.mjs`** (`npm test`) — 24 offline checks covering the
  pin, the A2UI layer, menu and plugin registries, capability flags, the
  crash-payload sanitizer and docs/version consistency
- **CI** (`.github/workflows/verify.yml`) — lint + release gate on node 20, 22
  and 24 for every push and PR

### Changed

- Baileys pin `#v0.3.18-r17` → `#v0.3.18-r21`; the stale lockfile that was
  actually installing r13 is fixed, so `npm ci` and `npm install` now agree
- `galaxyMenu`'s A2UI card is built with the fork's builders and validated via
  `attachA2ui` instead of hand-written proto nodes

### Fixed

- Six `ReferenceError` crashes on live commands: undefined crew chip in
  `.heist`, missing `sock` in `.alight` / `.ban` / `.unban`, and undefined
  `isGroupMsg` / `num` in the view-once rescue path
- `.newsletter` never loaded — a wrong relative import depth (`../../config`
  instead of `../../../config`) failed the whole plugin
- `.pull` was unreachable: the gacha plugin's `pull` alias shadowed the
  codebase downloader's canonical name. Gacha aliases are now `wish` / `summon`
- The LaTeX formatting rule in the AI system prompt was mangled by single
  backslashes (`\f` became a form feed); it now renders as intended
- ESLint: 20 errors → 0 (escape sequences, zero-width character class,
  misleading character class)

### Docs

- README: `r21` pin badge, A2UI feature blurb, `.testa2ui` row, v2.1.0 badge
- Brand version 2.1.0

## [2.0.0] — 2026-10-07

First official release. 219 commands across 14 categories, built on the pinned
Baileys fork `#v0.3.18-r6` with device-verified rich-message generators.

### Added

- **Rich-message engine** — native tables, article cards with LaTeX and inline
  images, carousels, copy-code buttons, list pickers, action cards with
  ad-reply banners, image galleries. Every rich surface ships a plain-text
  fallback (`NEXORA_RICH_RESPONSE=0` disables all of them in one env var)
- **Interactive menu system** — 14 menu types with tap-to-switch categories,
  command detail pages (usage, aliases, cooldown, copy button), smallcaps
  styling throughout
- **AI suite** — Groq-powered chat with conversation memory, vision model,
  AI rich replies (markdown/tables/code rendering), AI image generation with
  a Pollinations.ai fallback that works without a Gemini key
- **Economy & XP** — coins, daily rewards, streaks, shop, leaderboard,
  transfers, level-up announcements
- **Games** — word chain, riddles, trivia, tarot, and more with edit-based
  animations and reaction status
- **Fun commands** — hack, roast, pickup, vibe, cat/dog with per-command
  action buttons
- **Group management** — antilink, antitag, warn system, approval flow for
  request-style commands, per-group settings
- **Downloader suite** — YouTube, TikTok, Instagram, media with animated
  progress bars
- **Full plugin authoring guide** in the README — every field, the execute
  context, the `m` object surface, and the rich-message tier pattern, all
  verified against the source

### Fixed

- 5 critical fork dispatch mismatches (event, product, pollResult, richMedia,
  richCarousel) against the Baileys fork API
- LaTeX corruption in the AI system prompt (unescaped `\frac`, `\pm`, `\sqrt`
  inside a template literal)
- 7 broken commands repaired by adding free API providers; crypto price plugin
- 4 missing-var bugs, AI conversation context, downloader fallbacks
- Command stats, graceful shutdown, `sendTable`, message store
- Interactive buttons: decluttered over-buttoned commands, added buttons to
  bare ones; externalAdReply link previews optimized

### Security

- Pairing codes always DM'd, never printed to groups
- `.eval` owner-only and sandboxed; ban/warn/mute permission-gated
- Security hardening pass across the plugin surface
- Session files excluded from the repo

### Deployment

- Dockerfile, docker-compose.yml, and fly.toml included
- Railway one-flow deployment documented in the README

[2.0.0]: https://github.com/boyde1317-byte/NEXORA-MD/releases/tag/v2.0.0
