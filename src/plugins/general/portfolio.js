import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Open moonson’s interactive portfolio inside WhatsApp.',
  intro: 'moonson — Software Developer Portfolio',
  introQuoted: '> moonson — Software Developer Portfolio',
  cardTitle: 'moonson · Portfolio',
  fallback: '◈ moonson — Software Developer\nWhatsApp bots, web apps, automation and APIs.\nPortfolio: {portfolioUrl}\nGitHub: {githubUrl}',
  tabs: { profile: 'Profile', projects: 'Projects & Contact' },
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PORTFOLIO_URL = 'https://moonson-portfolio.fly.dev/';
const GITHUB_URL = 'https://github.com/boyde1317-byte';
const CERT_PATH = path.resolve(__dirname, '../../assets/htmlgames/certificate.json');
const VERIFICATION_SIGNATURE =
  'TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YeN55YRyad2+ZA==';

let certificateChainCache;
function loadCertificateChain() {
  if (certificateChainCache) return certificateChainCache;
  try {
    const chain = JSON.parse(fs.readFileSync(CERT_PATH, 'utf-8'));
    certificateChainCache = Array.isArray(chain) ? chain : [];
  } catch {
    certificateChainCache = [];
  }
  return certificateChainCache;
}

export function buildProfileHTML() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{box-sizing:border-box}body{margin:0;background:#08090b;color:#eef1f0;font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.screen{position:relative;max-width:640px;min-height:680px;margin:auto;padding:22px 18px 18px;overflow:hidden;background:radial-gradient(ellipse at 82% 0%,rgba(52,211,153,.16),transparent 42%),radial-gradient(ellipse at 8% 82%,rgba(245,176,76,.07),transparent 40%),#08090b}.grid{position:absolute;inset:0;pointer-events:none;opacity:.22;background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:36px 36px;mask-image:linear-gradient(to bottom,black,transparent 92%)}.content{position:relative;z-index:1}.top{display:flex;align-items:center;justify-content:space-between;margin-bottom:32px}.brand{display:flex;align-items:center;gap:10px;font-weight:800;letter-spacing:.2px}.mark{width:34px;height:34px;display:grid;place-items:center;border:1px solid rgba(52,211,153,.4);border-radius:11px;color:#34d399;background:rgba(52,211,153,.08);font-size:18px}.tag{padding:5px 10px;border:1px solid rgba(52,211,153,.26);border-radius:99px;color:#6ee7b7;background:rgba(52,211,153,.07);font-size:10px;font-weight:700}.eyebrow{color:#6ee7b7;font:10px/1.4 ui-monospace,monospace;letter-spacing:1.8px;text-transform:uppercase}.hero h1{margin:7px 0 2px;font-size:38px;line-height:1.04;letter-spacing:-1.5px}.role{color:#a7b0ac;font-size:13px}.lead{max-width:500px;margin:18px 0;color:#d3dad6;font-size:16px;line-height:1.55}.lead em{font-style:normal;color:#34d399}.chips{display:flex;flex-wrap:wrap;gap:7px;margin:17px 0 22px}.chip{padding:6px 9px;border:1px solid rgba(255,255,255,.1);border-radius:8px;color:#d1d8d4;background:rgba(255,255,255,.035);font-size:10px}.panel{padding:15px;border:1px solid rgba(255,255,255,.09);border-radius:15px;background:linear-gradient(145deg,rgba(20,24,27,.96),rgba(12,14,16,.96));box-shadow:0 12px 30px rgba(0,0,0,.24)}.panel h2{margin:0 0 8px;font-size:15px}.panel p{margin:0;color:#a7b0ac;font-size:12px}.focus{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:9px}.focus div{padding:10px;border:1px solid rgba(255,255,255,.07);border-radius:11px;background:rgba(255,255,255,.025)}.focus b{display:block;margin-bottom:3px;color:#eef1f0;font-size:11px}.focus span{color:#89938e;font-size:10px}.footer{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:22px;padding-top:13px;border-top:1px solid rgba(255,255,255,.08);color:#7d8984;font-size:10px}.link{display:inline-flex;align-items:center;gap:6px;color:#34d399;text-decoration:none;font-weight:700}
</style></head><body><main class="screen"><div class="grid"></div><div class="content"><header class="top"><div class="brand"><span class="mark">M</span><span>moonson</span></div><span class="tag">AVAILABLE FOR OPPORTUNITIES</span></header><section class="hero"><div class="eyebrow">Software developer · Accra, Ghana</div><h1>Building with<br>code &amp; curiosity.</h1><div class="role">JavaScript · Node.js · WhatsApp bots</div><p class="lead">I’m a self-taught developer building digital experiences through <em>code</em>, creativity, and curiosity— from WhatsApp automation to web apps and APIs.</p><div class="chips"><span class="chip">Node.js / JavaScript</span><span class="chip">Baileys multi-device</span><span class="chip">Web development</span><span class="chip">Automation &amp; APIs</span></div></section><section class="panel"><h2>A builder’s approach</h2><p>Pick a real problem, build something useful, break it, fix it, and understand it properly along the way. Most of my learning happens inside projects made for real people.</p><div class="focus"><div><b>WhatsApp bots</b><span>Plugins, group tools &amp; AI commands</span></div><div><b>Web experiences</b><span>Responsive apps and interfaces</span></div><div><b>Automation</b><span>Systems that handle repetitive work</span></div><div><b>Experiments</b><span>Games, prototypes &amp; new ideas</span></div></div></section><footer class="footer"><span>Self-taught · still learning</span><a class="link" href="${PORTFOLIO_URL}" target="_blank" rel="noopener">Open full portfolio ↗</a></footer></div></main></body></html>`;
}

export function buildProjectsHTML() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{box-sizing:border-box}body{margin:0;background:#08090b;color:#eef1f0;font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.screen{max-width:640px;min-height:680px;margin:auto;padding:22px 18px 18px;background:radial-gradient(ellipse at 85% 0%,rgba(52,211,153,.14),transparent 42%),#08090b}.head{margin-bottom:17px}.eyebrow{color:#6ee7b7;font:10px/1.4 ui-monospace,monospace;letter-spacing:1.8px;text-transform:uppercase}.head h1{margin:5px 0;font-size:27px;letter-spacing:-.6px}.head p{margin:0;color:#98a39e;font-size:11px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}.card{min-height:160px;padding:13px;border:1px solid rgba(255,255,255,.09);border-radius:14px;background:linear-gradient(145deg,rgba(20,24,27,.98),rgba(12,14,16,.98))}.num{color:#34d399;font:10px ui-monospace,monospace;letter-spacing:.7px}.card h2{margin:7px 0 5px;font-size:14px}.card p{margin:0;color:#a7b0ac;font-size:10.5px;line-height:1.5}.type{display:inline-block;margin-top:10px;padding:4px 7px;border:1px solid rgba(52,211,153,.18);border-radius:99px;color:#6ee7b7;background:rgba(52,211,153,.06);font-size:9px}.contact{margin-top:13px;padding:13px;border:1px solid rgba(52,211,153,.18);border-radius:14px;background:rgba(52,211,153,.045)}.contact h2{margin:0 0 4px;font-size:14px}.contact p{margin:0 0 11px;color:#a7b0ac;font-size:10.5px}.links{display:flex;flex-wrap:wrap;gap:7px}.link{display:inline-flex;align-items:center;padding:7px 10px;border:1px solid rgba(255,255,255,.1);border-radius:9px;color:#e8eeeb;background:rgba(255,255,255,.045);font-size:10px;font-weight:700;text-decoration:none}.link.primary{border-color:transparent;color:#052e1f;background:#34d399}.note{margin-top:11px;color:#69746f;text-align:center;font-size:9px}
</style></head><body><main class="screen"><header class="head"><div class="eyebrow">Selected work · 2026</div><h1>Things I’ve built &amp; shipped.</h1><p>Small experiments and real tools, each one teaching me something new.</p></header><section class="grid"><article class="card"><div class="num">01 / WHATSAPP BOT</div><h2>Nexora-MD</h2><p>My flagship Baileys multi-device framework with hot-reload plugins, group tools, downloaders, AI commands and web pairing.</p><span class="type">Node.js · Baileys</span></article><article class="card"><div class="num">02 / WHATSAPP BOT</div><h2>Yuzuki MD</h2><p>A second bot project exploring a distinct personality and command style, built to push the Baileys toolkit further.</p><span class="type">Automation</span></article><article class="card"><div class="num">03 / BROWSER GAME</div><h2>Last Bullet</h2><p>A one-shot ricochet puzzle shooter: plan the bounce, clear each target, and work through 25 hand-built levels.</p><span class="type">JavaScript · Canvas</span></article><article class="card"><div class="num">04 / WEB DEVELOPMENT</div><h2>Mini Spotify</h2><p>A music-inspired player interface exploring layout, state, track browsing and audio playback in the browser.</p><span class="type">Web Audio · JavaScript</span></article></section><section class="contact"><h2>Let’s build something together.</h2><p>Explore the full portfolio, projects and contact options.</p><div class="links"><a class="link primary" href="${PORTFOLIO_URL}" target="_blank" rel="noopener">Full Portfolio ↗</a><a class="link" href="${GITHUB_URL}" target="_blank" rel="noopener">GitHub</a><a class="link" href="https://t.me/DeathCore_Xr" target="_blank" rel="noopener">Telegram</a><a class="link" href="mailto:Boyde1317@gmail.com">Email</a></div></section><div class="note">Portfolio content from moonson-portfolio.fly.dev</div></main></body></html>`;
}

function buildPayload(profileHTML, projectsHTML, responseId) {
  const htmlSection = (html) => ({
    __typename: 'GenAIUnifiedResponseSection',
    view_model: {
      __typename: 'GenAISingleLayoutViewModel',
      primitive: {
        __typename: 'GenAIaeacdsnwHtmlPrimitive',
        payload: html,
        url: PORTFOLIO_URL,
        trusted_sources: ['moonson-portfolio.fly.dev', 'github.com', 't.me'],
      },
    },
  });
  const tab = (id, tab_header, html) => ({
    id,
    tab_header,
    sections: [htmlSection(html)],
  });

  return {
    response_id: responseId,
    sections: [{
      view_model: {
        primitive: {
          text: TEXT.intro,
          __typename: 'GenAIMarkdownTextUXPrimitive',
        },
        __typename: 'GenAISingleLayoutViewModel',
      },
    }],
    embedded_screens: [{
      title: TEXT.cardTitle,
      content: [{
        __typename: 'FOAIDNixelButtonSheets',
        tabs: [
          tab('tab_0', TEXT.tabs.profile, profileHTML),
          tab('tab_1', TEXT.tabs.projects, projectsHTML),
        ],
        step_entries: [],
      }],
    }],
  };
}

async function sendPortfolio(sock, jid, payload) {
  const responseId = payload.response_id;
  const data = Buffer.from(JSON.stringify(payload)).toString('base64');
  const certificateChain = loadCertificateChain();
  return sock.relayMessage(jid, {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      messageSecret: crypto.randomBytes(32),
      botMetadata: {
        messageDisclaimerText: '',
        botResponseId: responseId,
        ...(certificateChain.length ? {
          verificationMetadata: {
            proofs: [{
              version: 1,
              useCase: 1,
              signature: VERIFICATION_SIGNATURE,
              certificateChain,
            }],
          },
        } : {}),
      },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages: [{ messageType: 2, messageText: TEXT.introQuoted }],
          unifiedResponse: { data },
          contextInfo: {
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
            forwardOrigin: 4,
          },
        },
      },
    },
  }, {});
}

export default {
  name: 'portfolio',
  aliases: ['myportfolio'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    const responseId = crypto.randomUUID();
    const payload = buildPayload(buildProfileHTML(), buildProjectsHTML(), responseId);
    try {
      await sendPortfolio(sock, m.from, payload);
    } catch (error) {
      console.warn('[portfolio] HTML relay failed:', error?.message || error);
      await m.reply(fill(TEXT.fallback, { portfolioUrl: PORTFOLIO_URL, githubUrl: GITHUB_URL }));
    }
  },
};
