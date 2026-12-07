/**
 * crm3Modes.js — the pure half of the `.crm3` sub-modes.
 *
 * crm3.js is a ported Mother handler: it resolves a target message, walks its
 * children and builds relay code. Everything here works on a plain payload and
 * touches nothing else, so the sub-modes that reshape a message (clone,
 * forward) or describe it (payload, info) can be tested without a socket.
 */

/** Context fields that make a client paint the "Forwarded" tag. */
const FORWARD_KEYS = ['forwardingScore', 'isForwarded', 'forwardOrigin', 'forwardedAiBotMessageInfo'];

/**
 * Deep clone that keeps Buffers as Buffers. `structuredClone` turns them into
 * Uint8Array, and a media key that lost its type is a media key the relay
 * cannot decrypt.
 */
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

/**
 * A duplicate that carries no forwarding history: the exact payload, minus the
 * tags that tell a client where it came from. Empty context objects are
 * dropped, because an empty `contextInfo` still makes some clients render a
 * reply frame with nothing in it.
 */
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

/** Marks a payload as forwarded, keeping any score it already carried. */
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

/**
 * Every leaf path in a payload, with its type. This is the "what is actually
 * in here" view: `.crm3 payload` shows the whole tree, `.crm3 info` shows the
 * deepest leaves only, which is where the interesting fields live.
 */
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

/** The deepest leaves, as paths, deepest first. */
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

/** The mode list `.crm3 help` prints. */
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
