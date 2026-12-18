const brand = {
  name: "NEXORA MD",
  creator: "Moonson",
  signature: "By Moonson",
  version: "2.2.2",
  description: "Next Generation WhatsApp Multi-Device Framework",
  copyright: "© NEXORA MD 2.2 - By Moonson",
  core: "Nexora Core v2",
  engine: "Nexora Engine v2",
  ui: "Nexora Flow v2",
  plugins: "Nexora Modules v2",
  security: "Nexora Guard v2",
  ai: "Nexora Intelligence v2",
  tagline: "Engineered for reliability, extensibility, and a polished user experience.",

  contact: {
    username: "moonson3",
    link: "https://wa.me/moonson3",
  },
};

// Display text is generated from the plain values above, so renaming the
// bot or creator only needs one edit. Plain values stay canonical for
// metadata, pairing page and logs.
function styled(text, upper, lower, digits = null) {
  return [...text].map((ch) => {
    if (ch >= 'A' && ch <= 'Z') return String.fromCodePoint(upper + ch.charCodeAt(0) - 65);
    if (ch >= 'a' && ch <= 'z') return String.fromCodePoint(lower + ch.charCodeAt(0) - 97);
    if (digits && ch >= '0' && ch <= '9') return String.fromCodePoint(digits + ch.charCodeAt(0) - 48);
    return ch;
  }).join('');
}
const boldSans = (t) => styled(t, 0x1d5d4, 0x1d5ee, 0x1d7ec);
const italicSans = (t) => styled(t, 0x1d608, 0x1d622);
const script = (t) => styled(t, 0x1d4d0, 0x1d4ea);
const SMALLCAPS = { a:'ᴀ',b:'ʙ',c:'ᴄ',d:'ᴅ',e:'ᴇ',f:'ғ',g:'ɢ',h:'ʜ',i:'ɪ',j:'ᴊ',k:'ᴋ',l:'ʟ',m:'ᴍ',n:'ɴ',o:'ᴏ',p:'ᴘ',q:'q',r:'ʀ',s:'ꜱ',t:'ᴛ',u:'ᴜ',v:'ᴠ',w:'ᴡ',x:'x',y:'ʏ',z:'ᴢ' };
const smallcaps = (t) => [...t.toLowerCase()].map((ch) => SMALLCAPS[ch] || ch).join('');

brand.display = {
  name: boldSans(brand.name),
  creator: script(brand.creator),
  signature: script(brand.signature),
  description: italicSans(brand.description),
  copyright: smallcaps(brand.copyright),
  core: smallcaps(brand.core),
  engine: smallcaps(brand.engine),
  ui: smallcaps(brand.ui),
  plugins: smallcaps(brand.plugins),
  security: smallcaps(brand.security),
  ai: smallcaps(brand.ai),
  tagline: italicSans(brand.tagline),
};

export default brand;
