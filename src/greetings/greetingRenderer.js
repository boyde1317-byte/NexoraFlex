import fs from 'node:fs';
import path from 'node:path';
import { greetingConfig } from './greetingConfig.js';
import { messageCapability } from './messageCapability.js';
import { welcome1 } from './greetingStyles/welcome1.js';
import { welcome2 } from './greetingStyles/welcome2.js';
import { welcome3 } from './greetingStyles/welcome3.js';
import { welcome4 } from './greetingStyles/welcome4.js';
import { welcome5 } from './greetingStyles/welcome5.js';
import { db } from '../database/db.js';
import { mentionLabel, resolveMentionJid } from '../lib/text.js';
import { strings, fill } from '../../config/strings.js';
import { resolveDisplayIdentity } from '../lib/identity.js';

// Edit text here
const TEXT = { thisGroup: 'this group' };

const profilePicCache = new Map();
const queue = [];
let processingQueue = false;

const STYLES = {
  1: welcome1,
  2: welcome2,
  3: welcome3,
  4: welcome4,
  5: welcome5
};

// Rapid joins collapse into one combined greeting (join-raid anti-spam).
const JOIN_BATCH_WINDOW_MS = 15000;
const pendingBatches = new Map(); // `${jid}:${in|out}` -> { users:Set, isWelcome, timer }

const enqueueTask = (task) => {
  queue.push(task);
  triggerQueue();
};

const triggerQueue = async () => {
  if (processingQueue) return;
  processingQueue = true;
  while (queue.length > 0) {
    const task = queue.shift();
    try {
      await task();
    } catch (err) {
      console.error('[GREETING RENDERER] Task execution error:', err);
    }
  }
  processingQueue = false;
};

export const greetingRenderer = {
  async getUserProfilePic(sock, userJid) {
    if (profilePicCache.has(userJid)) {
      return profilePicCache.get(userJid);
    }
    try {
      const url = await sock.profilePictureUrl(userJid, 'image');
      if (url) {
        profilePicCache.set(userJid, url);
        return url;
      }
    } catch (err) { /* profile pic privacy — benign */ }
    return null;
  },

  // Per-group flag wins when set; otherwise the global greeting.json flag.
  _isGreetingEnabled(jid, isWelcome) {
    const groupData = db.getGroup(jid);

    if (isWelcome) {
      if (typeof groupData.welcome === 'boolean') {
        return groupData.welcome;
      }
      return greetingConfig.getEnabled();
    } else {
      if (typeof groupData.goodbyeEnabled === 'boolean') {
        return groupData.goodbyeEnabled;
      }
      if (typeof groupData.goodbye === 'boolean') {
        return groupData.goodbye;
      }
      return greetingConfig.getGoodbyeEnabled();
    }
  },

  async renderAndSend({ sock, jid, userJid, isWelcome }) {
    // Participant entries can be objects ({ jid, ... }) — normalize first.
    if (userJid && typeof userJid === 'object') {
      userJid = userJid.jid || userJid.id || userJid.lid || null;
    }
    if (typeof userJid !== 'string' || !userJid.includes('@')) {
      console.warn('[GREETING RENDERER] Skipping render — invalid userJid:', JSON.stringify(userJid));
      return;
    }

    userJid = await resolveMentionJid(sock, userJid, jid);

    if (!this._isGreetingEnabled(jid, isWelcome)) {
      console.log(`[GREETING RENDERER] ${isWelcome ? 'Welcome' : 'Goodbye'} disabled for ${jid} (per-group or global)`);
      return;
    }

    const key = `${jid}:${isWelcome ? 'in' : 'out'}`;
    let batch = pendingBatches.get(key);
    if (!batch) {
      batch = { users: new Set(), isWelcome, timer: null };
      pendingBatches.set(key, batch);
    }
    batch.users.add(userJid);
    clearTimeout(batch.timer);
    batch.timer = setTimeout(() => {
      pendingBatches.delete(key);
      const users = [...batch.users];
      enqueueTask(() => this._flushBatch({ sock, jid, users, isWelcome: batch.isWelcome }));
    }, JOIN_BATCH_WINDOW_MS);
  },

  async _flushBatch({ sock, jid, users, isWelcome }) {
    try {
      // Combined greeting: mention text and mentions array stay together.
      if (users.length > 1) {
        let metadata;
        try {
          metadata = await sock.groupMetadata(jid);
        } catch { /* fall through without metadata */ }
        const groupName = metadata?.subject || TEXT.thisGroup;
        const memberCount = metadata?.participants?.length || 0;
        const resolvedUsers = await Promise.all(users.map(u => resolveMentionJid(sock, u, jid)));
        const nameList = resolvedUsers.map(mentionLabel).join(', ');
        const text = fill(isWelcome ? strings.greetings.welcomeBatch : strings.greetings.goodbyeBatch,
          { names: nameList, group: groupName });
        await sock.sendMessage(jid, { text, mentions: resolvedUsers });
        console.log(`[GREETING RENDERER] Batched ${users.length} users into one greeting for ${jid}`);
        return;
      }

      const userJid = users[0];

      let metadata;
      try {
        metadata = await sock.groupMetadata(jid);
      } catch (e) {
        console.error('[GREETING RENDERER] Failed to load group metadata:', e);
        return;
      }

      const groupName = metadata.subject || TEXT.thisGroup;
      const memberCount = metadata.participants ? metadata.participants.length : 1;
      let userMention = mentionLabel(userJid);
      const identity = await resolveDisplayIdentity(sock, userJid, jid).catch(() => null);
      if (identity?.username) userMention = `@${identity.username}`;
      else if (userMention === '@member' && identity?.number) userMention = `@${identity.number}`;
      else if (userMention === '@member' && identity?.pushName) userMention = `@${identity.pushName}`;
      const userNumber = userMention.slice(1);

      const profilePicUrl = await this.getUserProfilePic(sock, userJid);

      const variables = {
        userNumber,
        userMention,
        groupName,
        memberCount,
        profilePicUrl,
        mentionJid: userJid
      };

      const groupStyle = isWelcome ? db.getGroup(jid)?.welcomeStyle : db.getGroup(jid)?.goodbyeStyle;
      const activeStyleId = [1,2,3,4,5].includes(groupStyle) ? groupStyle : greetingConfig.getStyle();
      const style = STYLES[activeStyleId] || welcome1;

      let payload = null;
      try {
        payload = await style.render({ sock, jid, userJid, variables, isWelcome });
      } catch (err) {
        console.error(`[GREETING RENDERER] Error rendering style ${activeStyleId}:`, err);
        // Fallback to style 4 (minimal text, safe on every client).
        payload = await welcome4.render({ sock, jid, userJid, variables, isWelcome });
      }

      const messageType = Object.keys(payload).find(key => ['product', 'image', 'document', 'text'].includes(key));
      const capability = messageCapability[`${messageType}Message`] || {};

      if (messageType && !capability) {
        console.log(`[GREETING RENDERER] Fallback triggered. Unsupported message type: ${messageType}`);
        payload = {
          text: payload.caption || payload.text || payload.body || fill(strings.greetings.welcomeUser, { user: mentionLabel(userJid) }),
          mentions: [userJid]
        };
      }

      await sock.sendMessage(jid, payload);

      // Optional audio follow-up from media/greetings/.
      const audioSubdir = isWelcome ? 'welcome' : 'goodbye';
      const audioDir = path.join(process.cwd(), 'media', 'greetings', audioSubdir);

      if (fs.existsSync(audioDir)) {
        const files = fs.readdirSync(audioDir);
        const audioFile = files.find(f => f.endsWith('.mp3') || f.endsWith('.m4a') || f.endsWith('.ogg') || f.endsWith('.wav'));

        if (audioFile) {
          const absoluteAudioPath = path.join(audioDir, audioFile);
          console.log(`[GREETING RENDERER] Broadcasting secondary audio file: ${absoluteAudioPath}`);

          await sock.sendMessage(jid, {
            audio: { url: absoluteAudioPath },
            mimetype: 'audio/mp4',
            ptt: true
          });
        }
      }

    } catch (err) {
      console.error('[GREETING RENDERER] Failed to render greeting layout:', err);
    }
  }
};

export default greetingRenderer;
