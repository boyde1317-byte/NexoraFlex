export default {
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

  // Public contact handle. Anything a person reads or taps uses the username
  // link; the digits (OWNER_NUMBERS / the session JID) stay for WhatsApp
  // internals only: JIDs, vCards, payment identifiers, catalog ids.
  contact: {
    username: "moonson3",
    link: "https://wa.me/moonson3",
  },

  // Display variants — styled Unicode for chat-facing surfaces only
  // (.brand, .about, .credits, .version, and menu surfaces through the
  // displayName guard, which keeps a custom bot name plain). The plain
  // values above stay canonical: the pairing page, sticker metadata,
  // vCard/contact/booking/newsletter/order/catalog metadata and logs
  // read them directly and must never see styled text. No `version`
  // here on purpose — it always renders plain. Mix: bold-sans name,
  // cursive signature, small-caps labels, italic sentences. Styles
  // come from the same maps as .styletext
  // (src/plugins/utility/styletext.js).
  display: {
    name: "𝗡𝗘𝗫𝗢𝗥𝗔 𝗠𝗗",
    creator: "𝓜𝓸𝓸𝓷𝓼𝓸𝓷",
    signature: "𝓑𝔂 𝓜𝓸𝓸𝓷𝓼𝓸𝓷",
    description: "𝘕𝘦𝘹𝘵 𝘎𝘦𝘯𝘦𝘳𝘢𝘵𝘪𝘰𝘯 𝘞𝘩𝘢𝘵𝘴𝘈𝘱𝘱 𝘔𝘶𝘭𝘵𝘪-𝘋𝘦𝘷𝘪𝘤𝘦 𝘍𝘳𝘢𝘮𝘦𝘸𝘰𝘳𝘬",
    copyright: "© ɴᴇxᴏʀᴀ ᴍᴅ 2.2 - ʙʏ ᴍᴏᴏɴꜱᴏɴ",
    core: "ɴᴇxᴏʀᴀ ᴄᴏʀᴇ ᴠ2",
    engine: "ɴᴇxᴏʀᴀ ᴇɴɢɪɴᴇ ᴠ2",
    ui: "ɴᴇxᴏʀᴀ ꜰʟᴏᴡ ᴠ2",
    plugins: "ɴᴇxᴏʀᴀ ᴍᴏᴅᴜʟᴇꜱ ᴠ2",
    security: "ɴᴇxᴏʀᴀ ɢᴜᴀʀᴅ ᴠ2",
    ai: "ɴᴇxᴏʀᴀ ɪɴᴛᴇʟʟɪɢᴇɴᴄᴇ ᴠ2",
    tagline: "𝘌𝘯𝘨𝘪𝘯𝘦𝘦𝘳𝘦𝘥 𝘧𝘰𝘳 𝘳𝘦𝘭𝘪𝘢𝘣𝘪𝘭𝘪𝘵𝘺, 𝘦𝘹𝘵𝘦𝘯𝘴𝘪𝘣𝘪𝘭𝘪𝘵𝘺, 𝘢𝘯𝘥 𝘢 𝘱𝘰𝘭𝘪𝘴𝘩𝘦𝘥 𝘶𝘴𝘦𝘳 𝘦𝘹𝘱𝘦𝘳𝘪𝘦𝘯𝘤𝘦.",
  },
};
