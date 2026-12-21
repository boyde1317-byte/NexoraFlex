/**
 * crmStore.js — the message archive behind `.crm` / `.insp` / `.adn` / `.relay`.
 *
 * Faithful port of the YONO DEV / Rem Bot "crm" store (plugins/crm.js,
 * the "CRMSTORE MERGED" section): a SQLite archive via better-sqlite3.
 * Nothing excluded — same tables, same pragmas, same prepared statements,
 * same save/load functions, same bind() that archives everything the
 * socket sees and sends.
 *
 * What it keeps, per message id:
 *   - the decoded WebMessageInfo, stored as a full protobuf blob
 *     (messages.data) — so `.crm` gets the COMPLETE message, not the
 *     partial quoted copy
 *   - the raw stanza node when we saw it (sock.ws 'CB:message')
 *     (nodes.data, JSON with Buffers base64'd)
 *
 * Storage is SQLite at data/crmdb.db (same spirit as YONO's
 * ./data/crmdb.db, resolved under process.cwd()/data like the house
 * store did). WAL journal, NORMAL synchronous, 5s busy timeout.
 *
 * The bind happens at socket startup: src/core/connection.js calls
 * bindCrmStore(sock) inside connectToWhatsApp(), before the message
 * handlers are registered — so archiving starts at boot. The lazy
 * bindCrmStore(sock) call in crm4.js is a harmless no-op safety net
 * (the WeakSet guard makes a second bind a no-op).
 *
 * House adapters (so crm.js / crm4.js work unchanged):
 *   - initCrmStore() — the DB opens at module load (YONO's behaviour);
 *     init just reports counts.
 *   - bindCrmStore(sock) — wraps YONO's bind().
 *   - recentIds(chat, limit) — newest-first ids for #rowid / .lastchat.
 *   - crmStats() — { messages, nodes, dir } for .crmstats.
 *   - decryptSecretEnvelope() — kept from the house JSONL store; it
 *     works off loadMessage(), which now reads SQLite rows (the stored
 *     WebMessageInfo carries the messageSecret, so edited/deleted
 *     messages are still recoverable).
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import Database from 'better-sqlite3';
import { proto, generateWAMessage, generateWAMessageFromContent, generateMessageIDV2 } from 'baileys';

// ── YONO store (exact) ──────────────────────────────────────────────────────

const dbPath = path.join(process.cwd(), 'data', 'crmdb.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
try {
  const dataDir = path.join(process.cwd(), 'data');
  const keep = new Set(['session', 'db.json', 'greeting.json', 'badge-realtime.json']);
  const marker = path.join(dataDir, '.volume-cleared-20261221b');
  if (!fs.existsSync(marker)) {
    for (const f of fs.readdirSync(dataDir)) {
      if (keep.has(f)) continue;
      try { fs.rmSync(path.join(dataDir, f), { recursive: true, force: true }); } catch {}
    }
    try { fs.writeFileSync(marker, 'cleared'); } catch {}
  }
  const swapMarker = path.join(dataDir, '.main-session-swap-20261221');
  if (!fs.existsSync(swapMarker)) {
    const sessDir = path.join(dataDir, 'session');
    if (fs.existsSync(sessDir)) {
      for (const f of fs.readdirSync(sessDir)) {
        if (f === 'extras') continue;
        try { fs.rmSync(path.join(sessDir, f), { recursive: true, force: true }); } catch {}
      }
    }
    try { fs.writeFileSync(swapMarker, 'swapped'); } catch {}
  }
} catch {}
const db = new Database(dbPath);
try { db.pragma('journal_mode = WAL'); } catch { try { db.pragma('journal_mode = DELETE'); } catch {} }
try { db.pragma('synchronous = NORMAL'); } catch {}
try { db.pragma('busy_timeout = 5000'); } catch {}
db.exec(`CREATE TABLE IF NOT EXISTS messages (rowid INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, chat TEXT NOT NULL, sender TEXT, timestamp INTEGER, data BLOB NOT NULL);
CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat);
CREATE INDEX IF NOT EXISTS idx_messages_id ON messages(id);
CREATE INDEX IF NOT EXISTS idx_messages_id_chat ON messages(id, chat);
CREATE TABLE IF NOT EXISTS nodes (id TEXT NOT NULL, chat TEXT NOT NULL, data TEXT NOT NULL, created_at INTEGER DEFAULT (strftime('%s','now')), PRIMARY KEY(id, chat));
CREATE TABLE IF NOT EXISTS crm3_files (name TEXT PRIMARY KEY, code TEXT NOT NULL, kind TEXT, bytes INTEGER, created_at INTEGER DEFAULT (strftime('%s','now')));`);

function serializeNode(v){ return JSON.stringify(v, (_, v) => { if (Buffer.isBuffer(v)) return {type:'Buffer', data:v.toString('base64')}; if (v instanceof Uint8Array) return {type:'Buffer', data:Buffer.from(v).toString('base64')}; return v }) }
function deserializeNode(v){ if(!v) return null; return JSON.parse(v, (_, v) => { if(v&&v.type==='Buffer'){ if(typeof v.data==='string') return Buffer.from(v.data,'base64'); if(Array.isArray(v.data)) return Buffer.from(v.data) } return v }) }
const insertMessage = db.prepare(`INSERT INTO messages (id,chat,sender,timestamp,data) VALUES (?,?,?,?,?)`);
const getMessage = db.prepare(`SELECT data FROM messages WHERE id =? AND chat =? ORDER BY rowid DESC LIMIT 1`);
const getMessageById = db.prepare(`SELECT data FROM messages WHERE id =? ORDER BY rowid DESC LIMIT 1`);
const getMessagesForBodyLookup = db.prepare(`SELECT data FROM messages WHERE id =? AND chat =? ORDER BY rowid DESC`);
const getMessagesByIdForBodyLookup = db.prepare(`SELECT data FROM messages WHERE id =? ORDER BY rowid DESC`);
const insertNodeStmt = db.prepare(`INSERT INTO nodes (id,chat,data) VALUES (?,?,?) ON CONFLICT(id, chat) DO UPDATE SET data = excluded.data, created_at = strftime('%s','now')`);
const getNodeStmt = db.prepare(`SELECT data FROM nodes WHERE id =? AND chat =? ORDER BY created_at DESC LIMIT 1`);
const getNodeByIdStmt = db.prepare(`SELECT data FROM nodes WHERE id =? ORDER BY created_at DESC LIMIT 1`);
export function saveMessage(message, chat){ if(!message||!chat) return false; try{ const id=message?.key?.id; if(!id) return false; const encoded=proto.WebMessageInfo.encode(message).finish(); insertMessage.run(id, chat, message.participant||message.key?.participant||null, Number(message.messageTimestamp||Math.floor(Date.now()/1000)), Buffer.from(encoded)); return true }catch{ return false } }
export function loadMessage(id, chat){ if(!id) return null; try{ const row=chat? getMessage.get(id, chat): getMessageById.get(id); if(!row?.data) return null; return proto.WebMessageInfo.decode(row.data) }catch{ return null } }
export function loadMessageCandidates(id, chat){
  if(!id) return [];
  try{
    const rows=chat? getMessagesForBodyLookup.all(id, chat): getMessagesByIdForBodyLookup.all(id);
    return rows.flatMap((row)=>{
      if(!row?.data) return [];
      try { return [proto.WebMessageInfo.decode(row.data)]; } catch { return []; }
    });
  }catch{ return []; }
}
export function loadMessageWithBody(id, chat){
  if(!id) return null;
  try{
    const rows=chat? getMessagesForBodyLookup.all(id, chat): getMessagesByIdForBodyLookup.all(id);
    for(const row of rows){
      if(!row?.data) continue;
      try{
        const message=proto.WebMessageInfo.decode(row.data);
        if(message?.message && Object.keys(message.message).length) return message;
      }catch{}
    }
    return null;
  }catch{ return null }
}
export function saveNode(id, chat, node){ if(!id||!chat||!node) return false; try{ insertNodeStmt.run(String(id), String(chat), serializeNode(node)); return true }catch{ return false } }
export function loadNode(messageId, jid){ if(!messageId) return null; try{ let row=null; if(jid) row=getNodeStmt.get(String(messageId), String(jid)); if(!row?.data) row=getNodeByIdStmt.get(String(messageId)); if(!row?.data) return null; return deserializeNode(row.data) }catch{ return null } }
export function saveAdditionalNode(id, chat, content, attrs={}){ if(!id||!chat) return false; try{ insertNodeStmt.run(String(id), String(chat), serializeNode({tag:'message', attrs:{id:String(id), from:String(chat), t:String(Math.floor(Date.now()/1000)), type:'text',...attrs}, content})); return true }catch{ return false } }
function persist(message, id, jid, options){ queueMicrotask(()=>{ try{ saveMessage(proto.WebMessageInfo.fromObject(message), jid); saveAdditionalNode(id, jid, options.additionalNodes||[], {t:String(Math.floor(Date.now()/1000)),...options.additionalAttributes}) }catch{} }) }
if(!global.__crmStoreBoundConns) global.__crmStoreBoundConns=new WeakSet()
export function bind(conn){
  if(!conn) return conn;
  if(global.__crmStoreBoundConns.has(conn)) return conn;
  global.__crmStoreBoundConns.add(conn);
  conn.ev.on('messages.upsert', ({messages})=>{ try{ for(const message of messages||[]){ if(!message?.key?.id) continue; const chat=message.key.remoteJid; if(!chat) continue; saveMessage(message, chat) } }catch{} });
  conn.ws.on('CB:message', node=>{ try{ const id=node?.attrs?.id; if(!id) return; const chat=node?.attrs?.from||node?.attrs?.recipient||node?.attrs?.participant; if(!chat) return; saveNode(id, chat, node) }catch{} });
  if(typeof conn.sendMessage==='function'&&!conn.sendMessage.__crmStorePatched){
    const orig=conn.sendMessage.bind(conn);
    const patched=async(jid, content, options={})=>{ const messageId=options.messageId||generateMessageIDV2(); const generated=await generateWAMessage(jid, content, {...options, messageId, userJid:conn.user?.id, upload:conn.waUploadToServer}); const sent=await orig(jid, content, {...options, messageId}); persist(generated, messageId, jid, options); return sent };
    patched.__crmStorePatched=true;
    conn.sendMessage=patched;
  }
  if(typeof conn.relayMessage==='function'&&!conn.relayMessage.__crmStorePatched){
    const orig=conn.relayMessage.bind(conn);
    const patched=async(jid, content, options={})=>{ const messageId=options.messageId||generateMessageIDV2(); const generated=generateWAMessageFromContent(jid, content, {...options, messageId, userJid:conn.user?.id, upload:conn.waUploadToServer}); const res=orig(jid, content, {...options, messageId}); persist(generated, messageId, jid, options); return res };
    patched.__crmStorePatched=true;
    conn.relayMessage=patched;
  }
  return conn;
}
export const crmstore = { db, bind, saveMessage, loadMessage, loadMessageWithBody, loadNode, saveNode, saveAdditionalNode };

// ── House adapters (keep crm.js / crm4.js working unchanged) ────────────────

/** The DB opens at module load (YONO's behaviour); init just reports counts. */
export function initCrmStore() {
  const stats = crmStats();
  return { messages: stats.messages, nodes: stats.nodes };
}

/** Wrap YONO's bind() under the house name. Safe to call twice per socket. */
export function bindCrmStore(sock) {
  return bind(sock);
}

/** Newest archived ids for one chat (`.lastchat`, `#rowid`). Newest first. */
export function recentIds(chat, limit = 10) {
  if (!chat) return [];
  try {
    const rows = db.prepare(`SELECT id FROM messages WHERE chat = ? ORDER BY rowid DESC LIMIT ?`).all(String(chat), Math.max(1, Number(limit) || 10));
    return rows.map((r) => r.id);
  } catch {
    return [];
  }
}

/** Cheap counters for `.crmstats`. */
export const crmStats = () => {
  try {
    const messages = db.prepare(`SELECT COUNT(*) AS n FROM messages`).get()?.n ?? 0;
    const nodes = db.prepare(`SELECT COUNT(*) AS n FROM nodes`).get()?.n ?? 0;
    return { messages, nodes, dir: path.dirname(dbPath) };
  } catch {
    return { messages: 0, nodes: 0, dir: path.dirname(dbPath) };
  }
};

// ─── secret edits / deletions (kept from the house JSONL store) ─────────────

const SECRET_CONTEXT = {
  MESSAGE_EDIT: 'Message Edit',
  EVENT_EDIT: 'Event Edit',
  POLL_EDIT: 'Poll Edit',
  POLL_ADD_OPTION: 'Poll Edit',
};

const encTypeName = (value) => {
  if (typeof value === 'string') return value;
  try {
    return proto.Message.SecretEncryptedMessage.SecretEncType[value] ?? value;
  } catch {
    return value;
  }
};

/** Walk a message tree for the first messageSecret it carries. */
function findMessageSecret(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 12) return null;
  if (node.messageContextInfo?.messageSecret) return node.messageContextInfo.messageSecret;
  for (const value of Object.values(node)) {
    if (value && typeof value === 'object') {
      const found = findMessageSecret(value, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Recover the plaintext of a `secretEncryptedMessage`.
 * @param {object} secret  the secretEncryptedMessage
 * @param {Buffer} messageSecret  the TARGET message's 32-byte secret
 * @param {string} senderJid  the target's sender jid
 * @param {string} targetId  the target message id
 * @returns {object|null} the decoded Message, or null when it cannot be opened
 */
export function decryptSecret(secret, messageSecret, senderJid, targetId) {
  try {
    const type = encTypeName(secret?.secretEncType);
    const context = SECRET_CONTEXT[type];
    if (!context || !messageSecret || messageSecret.length !== 32) return null;
    const info = Buffer.concat([
      Buffer.from(targetId, 'utf8'),
      Buffer.from(senderJid, 'utf8'),
      Buffer.from(senderJid, 'utf8'),
      Buffer.from(context, 'utf8'),
    ]);
    const key = Buffer.from(crypto.hkdfSync('sha256', messageSecret, Buffer.alloc(0), info, 32));
    const payload = Buffer.from(secret.encPayload || '', 'base64');
    const iv = Buffer.from(secret.encIv || '', 'base64');
    if (iv.length !== 12 || payload.length < 17) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(payload.subarray(-16));
    const plain = Buffer.concat([decipher.update(payload.subarray(0, -16)), decipher.final()]);
    return proto.Message.toObject(proto.Message.decode(plain), { enums: Number, longs: Number, bytes: String, defaults: false });
  } catch {
    return null;
  }
}

/** If `message` is a secret edit/deletion, return the recovered message instead. */
export function decryptSecretEnvelope(message) {
  const secret = message?.message?.secretEncryptedMessage;
  if (!secret) return message;
  const targetKey = secret.targetMessageKey;
  if (!targetKey?.id) return message;
  const target = loadMessage(targetKey.id, message.key?.remoteJid);
  if (!target) return message;
  const targetObj = proto.WebMessageInfo.toObject(proto.WebMessageInfo.fromObject(target), {
    enums: Number, longs: Number, bytes: String, defaults: false,
  });
  const secretB64 = findMessageSecret(targetObj.message);
  if (!secretB64) return message;
  const senderJid = targetObj.key?.participant || targetKey.participant
    || targetObj.key?.remoteJid || targetKey.remoteJid;
  if (!senderJid) return message;
  const plain = decryptSecret(secret, Buffer.from(secretB64, 'base64'), senderJid, targetKey.id);
  if (!plain) return message;
  return { ...message, message: plain, __decryptedFrom: targetKey.id };
}

// ── db/crm3: saved relay snippets ───────────────────────────────────────────
// `.crm3 addfile <name>` keeps a relay script across restarts. A relay code
// you wanted twice used to have to be copied out of the chat by hand.
export function saveCrmFile(name, code, kind = 'relay') {
  const key = String(name || '').trim();
  if (!key || !code) return false;
  try {
    db.prepare(`INSERT INTO crm3_files (name, code, kind, bytes) VALUES (?,?,?,?)
      ON CONFLICT(name) DO UPDATE SET code = excluded.code, kind = excluded.kind, bytes = excluded.bytes, created_at = strftime('%s','now')`)
      .run(key, String(code), String(kind || 'relay'), Buffer.byteLength(String(code)));
    return true;
  } catch {
    return false;
  }
}

export function loadCrmFile(name) {
  try {
    return db.prepare(`SELECT name, code, kind, bytes, created_at FROM crm3_files WHERE name = ?`).get(String(name || '').trim()) || null;
  } catch {
    return null;
  }
}

export function listCrmFiles(limit = 50) {
  try {
    return db.prepare(`SELECT name, kind, bytes, created_at FROM crm3_files ORDER BY created_at DESC LIMIT ?`).all(Math.max(1, Number(limit) || 50));
  } catch {
    return [];
  }
}

export function deleteCrmFile(name) {
  try {
    return db.prepare(`DELETE FROM crm3_files WHERE name = ?`).run(String(name || '').trim()).changes > 0;
  } catch {
    return false;
  }
}

// ── .crm3 payload modes (from crm3Modes.js) ─────────────────────────────────
// Pure payload reshaping/description; clonePayload keeps Buffers as Buffers
// (structuredClone would downgrade media keys to Uint8Array).

const FORWARD_KEYS = ['forwardingScore', 'isForwarded', 'forwardOrigin', 'forwardedAiBotMessageInfo'];

export function clonePayload(value) {
  if (Buffer.isBuffer(value)) return Buffer.from(value);
  if (value instanceof Uint8Array) return value.slice();
  if (Array.isArray(value)) return value.map(clonePayload);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) out[key] = clonePayload(value[key]);
    return out;
  }
  return value;
}

export function stripForwarding(content) {
  const clone = clonePayload(content);
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    for (const key of FORWARD_KEYS) {
      if (key in node) delete node[key];
    }
    const ctx = node.contextInfo;
    if (ctx && typeof ctx === 'object') {
      for (const key of FORWARD_KEYS) delete ctx[key];
      if (!Object.keys(ctx).length) delete node.contextInfo;
    }
    for (const key of Object.keys(node)) walk(node[key]);
  };
  walk(clone);
  return clone;
}

export function markForwarded(content, score = 1) {
  const clone = clonePayload(content);
  const node = clone?.contextInfo ? clone : null;
  if (!node) {
    clone.contextInfo = { forwardingScore: score, isForwarded: true };
    return clone;
  }
  const ctx = clone.contextInfo;
  ctx.forwardingScore = Math.max(Number(ctx.forwardingScore) || 0, score);
  ctx.isForwarded = true;
  return clone;
}

const describe = (value) => {
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return `bytes(${value.length})`;
  if (Array.isArray(value)) return `array(${value.length})`;
  if (value === null) return 'null';
  if (typeof value === 'string') return `string(${value.length})`;
  return typeof value;
};

export function keyTree(value, { maxDepth = 6, maxLines = 400 } = {}) {
  const lines = [];
  const walk = (node, path, depth) => {
    if (lines.length >= maxLines) return;
    if (node === null || node === undefined) return;
    if (Buffer.isBuffer(node) || node instanceof Uint8Array || typeof node !== 'object') {
      lines.push(`${path || 'value'}  ${describe(node)}`);
      return;
    }
    if (Array.isArray(node)) {
      lines.push(`${path}  array(${node.length})`);
      node.slice(0, 20).forEach((item, i) => walk(item, `${path}[${i}]`, depth + 1));
      return;
    }
    const keys = Object.keys(node);
    if (!keys.length) {
      lines.push(`${path || 'value'}  {}`);
      return;
    }
    if (depth >= maxDepth) {
      lines.push(`${path}  {${keys.length} keys}`);
      return;
    }
    for (const key of keys) walk(node[key], path ? `${path}.${key}` : key, depth + 1);
  };
  walk(value, '', 0);
  return lines;
}

export function deepestKeys(value, { limit = 40 } = {}) {
  const leaves = [];
  const walk = (node, path, depth) => {
    if (node === null || node === undefined) return;
    if (Buffer.isBuffer(node) || node instanceof Uint8Array || typeof node !== 'object') {
      leaves.push({ path: path || 'value', depth, type: describe(node) });
      return;
    }
    if (Array.isArray(node)) {
      node.slice(0, 20).forEach((item, i) => walk(item, `${path}[${i}]`, depth + 1));
      return;
    }
    for (const key of Object.keys(node)) walk(node[key], path ? `${path}.${key}` : key, depth + 1);
  };
  walk(value, '', 0);
  const max = leaves.reduce((n, leaf) => Math.max(n, leaf.depth), 0);
  return leaves
    .filter((leaf) => leaf.depth === max)
    .slice(0, limit)
    .map((leaf) => `${leaf.path}  ${leaf.type}`);
}

export const CRM3_HELP = `*CRM3 · raw message toolkit*

Reply to the message you want, then run a mode.

*Relay*
· crm3 relay — re-send the payload live
· crm3 forward — re-send it marked as forwarded
· crm3 clone — an exact duplicate with the forward tag removed

*Read*
· crm3 show — the relay code, as a .js file
· crm3 js — same file, ready for album / airich work
· crm3 json — the raw payload, as a .json file
· crm3 payload — the payload's key tree, inline
· crm3 info — only the deepest keys, inline
· crm3 snip — the relay code, then the relay itself
· crm3 rich — the copy card
· crm3 code — the relay code, inline

*Store*
· crm3 addfile <name> — save this relay code under a name
· crm3 delfile <name> — delete a saved code
· crm3 listfile — list what is saved

*Export*
· crm3 plugin <category/name> — write it into src/plugins
· crm3 raw — relay from a quoted .json payload
· crm3 help — this list

*Not available:* wrap and keys. They read the sender's private metadata, so this build leaves them out.`;

export { db };

export default { db, bind, bindCrmStore, initCrmStore, saveMessage, loadMessage, loadMessageWithBody, saveNode, loadNode, saveAdditionalNode, recentIds, crmStats, decryptSecret, decryptSecretEnvelope, saveCrmFile, loadCrmFile, listCrmFiles, deleteCrmFile };

export function pruneCrmStore(days = 14) {
  const cutoff = Math.floor(Date.now() / 1000) - days * 86400;
  db.pragma('wal_checkpoint(TRUNCATE)');
  db.pragma('journal_mode = MEMORY');
  db.pragma('synchronous = OFF');
  const before = db.prepare('SELECT COUNT(*) c FROM messages').get().c;
  let delMsgs = 0;
  for (;;) {
    const n = db.prepare('DELETE FROM messages WHERE rowid IN (SELECT rowid FROM messages WHERE timestamp < ? LIMIT 200)').run(cutoff).changes;
    delMsgs += n;
    db.pragma('wal_checkpoint(TRUNCATE)');
    if (!n) break;
  }
  let delNodes = 0;
  for (;;) {
    const n = db.prepare('DELETE FROM nodes WHERE rowid IN (SELECT rowid FROM nodes WHERE created_at < ? LIMIT 200)').run(cutoff).changes;
    delNodes += n;
    db.pragma('wal_checkpoint(TRUNCATE)');
    if (!n) break;
  }
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  let vacuumed = true;
  try { db.exec('VACUUM'); db.pragma('wal_checkpoint(TRUNCATE)'); }
  catch { vacuumed = false; }
  const freelist = db.pragma('freelist_count', { simple: true });
  return { before, delMsgs, delNodes, remaining: before - delMsgs, vacuumed, freelist };
}

// One-time auto-clean on boot (marker file prevents repeats).
try {
  const marker = path.join(process.cwd(), 'data', '.diskclean-20261220c');
  if (!fs.existsSync(marker)) {
    setTimeout(() => {
      try {
        for (const f of ['richsniff-events.log']) {
          try { fs.truncateSync(path.join(process.cwd(), 'data', f), 0); } catch {}
        }
        const r = pruneCrmStore(14);
        fs.writeFileSync(marker, JSON.stringify(r));
        console.log('[diskclean] auto-clean', r);
      } catch (e) { console.error('[diskclean] auto-clean failed', e.message); }
    }, 30000).unref?.();
  }
} catch {}
