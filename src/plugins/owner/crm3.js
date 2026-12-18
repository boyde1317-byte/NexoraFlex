/*
 * crm plugins
 * by Nixel
 *
 * Do not remove this watermark.
 * Channel: https://whatsapp.com/channel/0029VbCV1ck8fewpdNb2TY2k
 *
 * Version: v1-b
 * Source: plugins/owner-crm.js
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { proto } from 'baileys';
import { Button, AIRich } from '../../lib/NIXCODE.js';
import {
	bindCrmStore,
	crmstore,
	saveCrmFile,
	listCrmFiles,
	deleteCrmFile,
} from '../../lib/crmStore.js';
import { CRM3_HELP, clonePayload, stripForwarding, markForwarded, keyTree, deepestKeys } from '../../lib/crm3Modes.js';
import { validatePluginSource, resolveTarget } from './sfp.js';

// Edit text here
const TEXT = {
  description: "Raw message toolkit: reply to a message with .crm3 (relay file) or a sub-mode (relay, forward, clone, show, js, json, payload, info, snip, rich, code, addfile, delfile, listfile, plugin, raw, help). Aliases .crm3btn/.insp3/.adn3/.relay3/.lastchat3 still work.",
};

const motherHandler = async (m, { conn, text, command }) => {
	const args = String(text || '')
		.trim()
		.split(/\s+/)
		.filter(Boolean);

	// ── v3 sub-modes that need no target ────────────────────────────────────
	if (command === 'help') {
		return m.reply(CRM3_HELP);
	}

	if (command === 'listfile') {
		const rows = listCrmFiles();
		if (!rows.length) return m.reply('db/crm3 is empty. Save one with .crm3 addfile <name>.');
		const lines = rows.map((r) => `· ${r.name}  (${r.kind || 'relay'}, ${r.bytes} B)`);
		return m.reply(`*db/crm3 · ${rows.length} saved*\n\n${lines.join('\n')}`);
	}

	if (command === 'delfile') {
		const name = String(args[0] || '').trim();
		if (!name) return m.reply('Which one? .crm3 delfile <name>');
		return m.reply(deleteCrmFile(name) ? `Deleted db/crm3/${name}.` : `Nothing saved as ${name}.`);
	}

	if (command === 'raw') {
		if (!m.quoted) return m.reply('Reply to a .json payload file with .crm3 raw.');
		let rawText;
		try {
			const buf = await m.quoted.download();
			rawText = Buffer.from(buf).toString('utf8');
		} catch (err) {
			return m.reply(`Could not read that file: ${err.message}`);
		}
		let parsed;
		try {
			parsed = JSON.parse(rawText);
		} catch (err) {
			return m.reply(`That is not valid JSON: ${err.message}`);
		}
		const payload = parsed?.message && typeof parsed.message === 'object' ? parsed.message : parsed;
		if (!payload || typeof payload !== 'object' || !Object.keys(payload).length) {
			return m.reply('That JSON does not hold a message payload.');
		}
		const id = await conn.relayMessage(m.chat, clonePayload(payload), {});
		return m.reply(`Relayed · ${id}`);
	}

	if (command === 'lastchat') {
		const parsed = Number(args[0] || 10);
		const limit = Math.min(Math.max(Number.isFinite(parsed) ? parsed : 10, 1), 100);

		const rows = getLastChatRows(crmstore, m, limit);

		if (!rows.length) {
			return m.reply('No messages were found.');
		}

		return m.reply(formatLastChat(rows));
	}

	const rowMatch = args[0]?.match(/^#(\d+)$/);
	const rowid = rowMatch ? Number(rowMatch[1]) : null;

	let chatId;
	let targetId;
	let msgSource;
	let rmsg;

	if (rowid !== null) {
		const row = crmstore.db
			.prepare(
				`
				SELECT rowid, id, chat, sender, timestamp, data
				FROM messages
				WHERE rowid = ?
				LIMIT 1
				`
			)
			.get(rowid);

		if (!row) {
			return m.reply(`Message with row ID #${rowid} was not found.`);
		}

		try {
			rmsg = proto.WebMessageInfo.toObject(proto.WebMessageInfo.decode(row.data), {
				enums: Number,
				longs: Number,
				bytes: String,
				defaults: false,
			});
		} catch (e) {
			return m.reply(`Could not decode row ID #${rowid}:\n${e.message}`);
		}

		chatId = row.chat;
		targetId = row.id;
		msgSource = `rowid:${rowid}`;
	} else {
		if (!m.quoted) {
			const usage = `📌 *.${command}* requires a replied-to message.

*Commands:*
• .crm3 → Generate a relay file from the message
• .crm3 #rowid → Generate a relay file from a SQLite row
• .crm3btn → Show raw data and relay code with copy buttons
• .adn3 → Export the message's AdditionalNodes
• .insp3 → Export the raw message payload as JSON
• .relay3 → Relay the message and its children
• .lastchat3 <count> → List recent messages by timestamp

*Optional flags:*
• -raw → Export the raw JSON
• -message → Export only the message section
• -relay → Export relay code
• -file → Send the export as a document
• -snip → Show the result as a code snippet
• -nofilter → Keep all AdditionalNodes
• -nochild → Skip child-message search
• -noproto → Skip deep protocolMessage/secretEncryptedMessage search

Examples:
.crm3
.crm3 #4825
.crm3 #4825 -snip
.insp3 -noproto -raw -file
.relay3 -nochild
.lastchat3
.lastchat3 10`;

			return m.reply(usage);
		}

		chatId = m.quoted.chat || m.chat;
		targetId = m.quoted.id;

		const sources = [
			{
				type: 'crmstore',
				data: crmstore.loadMessage(targetId, chatId),
			},
			{
				type: 'quotedObj',
				data: await m.getQuotedObj?.(),
			},
			{
				type: 'fakeObj',
				data: m.quoted?.fakeObj,
			},
		];

		const source = sources.find((v) => v.data?.message && Object.keys(v.data.message).length > 0);

		msgSource = source?.type;
		rmsg = source?.data;
	}

	let msg;

	if (rmsg) {
		msg = await normalizeMessage(rmsg, crmstore, chatId);
	}

	if (!msg?.message) {
		return m.reply(`Invalid message (${typeof msg?.message})`);
	}

	const messageId = msg.key?.id || targetId;
	const rawNode = loadBestNode(crmstore, messageId, chatId, msg);
	const nodeAttrs = getNodeAttributes(rawNode);
	const nodeContent = getNodeContent(rawNode);

	const type = Object.keys(msg.message).find((v) => !['messageContextInfo', 'senderKeyDistributionMessage'].includes(v)) || 'unknown';

	const additionalNodes = filterAdditionalNodes(nodeContent);
	const relayOptions = getRelayOptions(rawNode);

	const parentSender = getSenderIdentity(msg.key);

	const noChild = text.includes('-nochild');
	const noProto = text.includes('-noproto');

	const stats = {
		fails: 0,
	};

	const childTree = noChild ? [] : await buildChildTree(crmstore, chatId, messageId, parentSender, 50, 0, 5, new Set(), !noProto, stats);

	// ── v3 sub-modes that work on the resolved payload ──────────────────────
	if (SUB_MODES.has(command)) {
		const relayCode = buildRelayScript(stringifySnippet(msg.message), stringifySnippet(relayOptions), childTree);

		if (command === 'forward' || command === 'clone') {
			const payload = command === 'clone' ? stripForwarding(msg.message) : markForwarded(msg.message);
			const newParentId = await conn.relayMessage(m.chat, payload, relayOptions);
			if (!noChild) await relayChildTree(conn, m.chat, childTree, newParentId);
			return m.reply(`${command === 'clone' ? 'Cloned' : 'Forwarded'} ${type} · ${newParentId}`);
		}

		if (command === 'snip') {
			await conn.sendMessage(
				m.chat,
				{ document: Buffer.from(relayCode), fileName: `${type}.js`, mimetype: 'application/javascript' },
				{ quoted: m }
			);
			const newParentId = await conn.relayMessage(m.chat, structuredClone(msg.message), relayOptions);
			if (!noChild) await relayChildTree(conn, m.chat, childTree, newParentId);
			return m.reply(`Relayed · ${newParentId}`);
		}

		if (command === 'payload') {
			return m.reply(`*${type} · payload*\n\n${keyTree(msg.message).join('\n')}`);
		}

		if (command === 'info') {
			return m.reply(`*${type} · deepest keys*\n\n${deepestKeys(msg.message).join('\n')}`);
		}

		if (command === 'code') {
			return m.reply(relayCode);
		}

		if (command === 'addfile') {
			const name = String(args[0] || '').trim();
			if (!name) return m.reply('Name it: .crm3 addfile <name>');
			const ok = saveCrmFile(name, relayCode, type);
			return m.reply(ok ? `Saved db/crm3/${name}.js (${Buffer.byteLength(relayCode)} B)` : 'Could not save that one.');
		}

		if (command === 'plugin') {
			const rel = String(args[0] || '').trim();
			const target = resolveTarget(rel);
			if (!target) return m.reply('Give it a target inside src/plugins: .crm3 plugin media/relaycard');
			const pluginName = path.basename(target, '.js');
			const category = path.basename(path.dirname(target));
			const source = buildPluginSource({ pluginName, category, type, payload: msg.message, options: relayOptions });
			const verdict = validatePluginSource(source, pluginName);
			if (!verdict.ok) return m.reply(`Rejected, nothing written.\n\n${verdict.reason}`);
			if (fs.existsSync(target) && !text.includes('--force')) {
				return m.reply(`${path.relative(process.cwd(), target)} already exists. Add --force to replace it.`);
			}
			fs.mkdirSync(path.dirname(target), { recursive: true });
			fs.writeFileSync(target, source.endsWith('\n') ? source : `${source}\n`);
			return m.reply(`Saved ${path.relative(process.cwd(), target)}\n\nApply it with .reload ${pluginName}`);
		}
	}

	if (command === 'relay') {
		const newParentId = await conn.relayMessage(m.chat, structuredClone(msg.message), relayOptions);

		await relayChildTree(conn, m.chat, childTree, newParentId);

		return m.reply(newParentId);
	}

	const rawPayload = {
		message: msg,
		node: rawNode,
		additionalAttributes: nodeAttrs,
		additionalNodes,
	};

	const raw = stringify(rawPayload);
	const message = stringify(msg.message);
	const key = stringify(msg.key);
	const options = stringifySnippet(relayOptions);

	const participant = msg.key?.remoteJid || msg.key?.participant || msg.key?.participantAlt || '-';

	const msgId = msg.key?.id || targetId || '-';

	const snippetMessage = stringifySnippet(msg.message);

	const relayCode = buildRelayScript(snippetMessage, stringifySnippet(relayOptions), childTree);

	const files = {
		raw,
		message,
		relay: relayCode,
	};

	const exportType = ['raw', 'message', 'relay'].find((v) => text.includes(`-${v}`));

	if (exportType) {
		if (text.includes('-file')) {
			return conn.sendMessage(
				m.chat,
				{
					document: Buffer.from(files[exportType]),
					fileName: exportType === 'relay' ? `${type}.js` : `${exportType}.json`,
					mimetype: exportType === 'relay' ? 'application/javascript' : 'application/json',
				},
				{ quoted: m }
			);
		}

		return m.reply(files[exportType]);
	}

	const isSnip = text.includes('-snip');

	const formatChat = (chat) => {
		if (!chat) {
			return '-';
		}

		return isSnip ? `${chat.slice(0, 7)}.....${chat.split('@')[1] || ''}` : chat;
	};

	const formatId = (id) => {
		if (!id) {
			return '-';
		}

		return isSnip ? `${id.slice(0, 7)}.....` : id;
	};

	const childrenCount = countTree(childTree);
	const childrenLine = stats.fails ? `${childrenCount} (${stats.fails} fail)` : `${childrenCount}`;

	const sender = msg.key?.participant || msg.key?.participantAlt || msg.key?.remoteJid || m.quoted?.sender || '-';

	const nodeChat = rawNode?.attrs?.from || rawNode?.attrs?.to || rawNode?.attrs?.recipient || '-';

	const metadata = `• Type     : ${type}
• Source   : ${msgSource || '-'}
• Chat     : ${formatChat(chatId)}
• Node Chat: ${formatChat(nodeChat)}
• ID       : ${formatId(messageId)}
• Node ID  : ${formatId(rawNode?.attrs?.id || '-')}
• Sender   : ${sender.split('@')[0]}
• Node Tag : ${rawNode?.tag || '-'}
• Attrs    : ${Object.keys(nodeAttrs).length}
• Children : ${childrenLine}`;

	if (command === 'insp') {
		const inspPayload = attachChildren(rawPayload, childTree);

		if (isSnip) {
			const imsg = stringify(inspPayload);

			if (imsg.length > 20000) {
				await m.react('❌');
				return m.reply('The payload is too large to send as a snippet.');
			}

			return new AIRich(conn).addText('# 📥️ Raw Snippet').addMetadata(metadata).addSuggest([type, chatId, messageId]).addCode('javascript', imsg).send(m.chat, {
				quoted: m,
				includesSubmessages: false,
			});
		}

		return conn.sendMessage(
			m.chat,
			{
				document: Buffer.from(stringify(inspPayload)),
				fileName: `${type}.json`,
				mimetype: 'application/json',
				caption: metadata,
			},
			{ quoted: m }
		);
	}

	const adn = text.includes('-nofilter') ? additionalNodes : filterAdditionalNodes(additionalNodes);

	if (command === 'adn' && !adn.length) {
		return m.reply('No AdditionalNodes captured 📷');
	}

	if (command === 'crm') {
		if (isSnip) {
			if (relayCode.length > 20000) {
				await m.react('❌');
				return m.reply('The payload is too large to send as a snippet.');
			}

			return new AIRich(conn).addText('# ⚡ Relay Snippet').addMetadata(metadata).addSuggest([type, chatId, messageId]).addCode('javascript', relayCode).send(m.chat, {
				quoted: m,
				includesSubmessages: false,
			});
		}

		return conn.sendMessage(
			m.chat,
			{
				document: Buffer.from(relayCode),
				fileName: `${type}.js`,
				mimetype: 'application/javascript',
				caption: metadata,
			},
			{ quoted: m }
		);
	}

	if (command === 'adn') {
		if (isSnip) {
			return new AIRich(conn).addText('# 📸 AdditionalNode Captured').addMetadata(metadata).addSuggest([type, chatId, messageId]).addCode('javascript', stringifySnippet(adn)).send(m.chat, {
				quoted: m,
			});
		}

		return conn.sendMessage(
			m.chat,
			{
				document: Buffer.from(stringify(adn)),
				fileName: 'additionalNodes.json',
				mimetype: 'application/json',
			},
			{ quoted: m }
		);
	}

	if (command === 'crm2') {
		return new Button(conn)
			.setTitle(capitalize(type))
			.setBody(metadata + '\n\n' + raw)
			.setMedia({
				document: Buffer.from(relayCode),
				mimetype: 'application/javascript',
				fileName: `${type}.js`,
			})
			.setParams({
				bottom_sheet: {
					in_thread_buttons_limit: 3,
					divider_indices: [1, 2, 3, 4, 5, 6],
					list_title: 'Payload Options',
					button_title: 'Other',
				},
			})
			.addCopy('Copy Full Raw', raw)
			.addCopy('Copy Relay Code', relayCode)
			.addCopy('Copy Payload', message)
			.addCopy('Copy Key', key)
			.addCopy('Copy Sender', participant)
			.addCopy('Copy Message ID', msgId)
			.addCopy('Copy Options', options)
			.send(m.chat, {
				quoted: m,
			});
	}
};


const ignoredTags = new Set(['device-identity', 'quality_control', 'enc', 'hsm', 'verified_name', 'multicast', 'reporting', 'unavailable', 'rcat']);

const ignoredAttributes = new Set(['id', 'from', 'to', 'participant', 'recipient', 'type', 'sts', 'verified_level', 'notify', 'addressing_mode', 'verified_name', 'participant_pn', 't', 'count']);

const SECRET_CONTEXT = {
	EVENT_EDIT: 'Event Edit',
	MESSAGE_EDIT: 'Message Edit',
	POLL_EDIT: 'Poll Edit',
	POLL_ADD_OPTION: 'Poll Edit',
};

function loadBestNode(crmstore, messageId, chatId, msg) {
	if (!crmstore || !messageId) {
		return null;
	}

	let node = null;

	try {
		node = crmstore.loadNode(messageId, chatId);
	} catch {}

	if (node) {
		return node;
	}

	const alternativeChats = [chatId, msg?.key?.remoteJid, msg?.key?.remoteJidAlt, msg?.key?.participant, msg?.key?.participantAlt, msg?.key?.senderPn, msg?.key?.senderLid].filter(Boolean);

	for (const jid of [...new Set(alternativeChats)]) {
		if (jid === chatId) {
			continue;
		}

		try {
			node = crmstore.loadNode(messageId, jid);
		} catch {}

		if (node) {
			return node;
		}
	}

	try {
		const raw = crmstore.loadNode(messageId);

		if (raw) {
			return raw;
		}
	} catch {}

	return null;
}

function getNodeAttributes(node) {
	if (!node?.attrs || typeof node.attrs !== 'object' || Array.isArray(node.attrs)) {
		return {};
	}

	const attrs = {
		...node.attrs,
	};

	for (const key of ignoredAttributes) {
		delete attrs[key];
	}

	return attrs;
}

function getNodeContent(node) {
	if (!node || !Array.isArray(node.content)) {
		return [];
	}

	return node.content;
}

function normalizeMessage(rmsg, crmstore, chat) {
	const normalized = proto.WebMessageInfo.toObject(proto.WebMessageInfo.fromObject(rmsg), {
		enums: Number,
		longs: Number,
		bytes: String,
		defaults: false,
	});

	return decryptSecretEnvelope(normalized, crmstore, chat);
}

async function decryptSecretEnvelope(msg, crmstore, chat) {
	const secret = msg?.message?.secretEncryptedMessage;

	if (!secret) {
		return msg;
	}

	const type = secretEncTypeName(secret.secretEncType);

	if (!['MESSAGE_EDIT', 'EVENT_EDIT', 'POLL_EDIT', 'POLL_ADD_OPTION'].includes(type)) {
		return msg;
	}

	const targetKey = secret.targetMessageKey;

	if (!targetKey?.id) {
		return msg;
	}

	const target = loadTargetSecret(crmstore, chat, targetKey);

	if (!target) {
		return msg;
	}

	const decrypted = decryptSecretMessage(secret, target, type);

	if (!decrypted) {
		return msg;
	}

	return {
		...msg,
		message: decrypted,
	};
}

function getSenderIdentity(key) {
	if (!key) {
		return {
			me: false,
			jids: new Set(),
		};
	}

	if (key.fromMe) {
		return {
			me: true,
			jids: new Set(),
		};
	}

	const jids = new Set([key.participant, key.participantAlt].filter(Boolean));

	if (!jids.size && key.remoteJid) {
		jids.add(key.remoteJid);
	}

	return {
		me: false,
		jids,
	};
}

function sameSender(a, b) {
	if (!a || !b) {
		return false;
	}

	if (a.me || b.me) {
		return a.me && b.me;
	}

	for (const jid of a.jids) {
		if (b.jids.has(jid)) {
			return true;
		}
	}

	return false;
}

function getSenderId(key) {
	const identity = getSenderIdentity(key);

	if (identity.me) {
		return 'me';
	}

	return identity.jids.values().next().value || null;
}

function collectDeepKeys(node, depth = 0, maxDepth = 12, out = []) {
	if (!node || typeof node !== 'object' || depth > maxDepth) {
		return out;
	}

	if (node.protocolMessage?.key) {
		out.push(node.protocolMessage.key);
	}

	if (node.secretEncryptedMessage?.targetMessageKey) {
		out.push(node.secretEncryptedMessage.targetMessageKey);
	}

	for (const value of Object.values(node)) {
		if (value && typeof value === 'object') {
			collectDeepKeys(value, depth + 1, maxDepth, out);
		}
	}

	return out;
}

function collectSecretMessages(node, depth = 0, maxDepth = 12, out = []) {
	if (!node || typeof node !== 'object' || depth > maxDepth) {
		return out;
	}

	if (node.secretEncryptedMessage) {
		out.push(node.secretEncryptedMessage);
	}

	for (const value of Object.values(node)) {
		if (value && typeof value === 'object') {
			collectSecretMessages(value, depth + 1, maxDepth, out);
		}
	}

	return out;
}

function findMessageSecret(node, depth = 0, maxDepth = 12) {
	if (!node || typeof node !== 'object' || depth > maxDepth) {
		return null;
	}

	if (node.messageContextInfo?.messageSecret) {
		return node.messageContextInfo.messageSecret;
	}

	for (const value of Object.values(node)) {
		if (value && typeof value === 'object') {
			const found = findMessageSecret(value, depth + 1, maxDepth);

			if (found) {
				return found;
			}
		}
	}

	return null;
}

function loadTargetSecret(crmstore, chat, targetKey) {
	try {
		const row = crmstore.loadMessage(targetKey.id, chat);

		if (!row) {
			return null;
		}

		const normalized = proto.WebMessageInfo.toObject(proto.WebMessageInfo.fromObject(row), {
			enums: Number,
			longs: Number,
			bytes: String,
			defaults: false,
		});

		const secretB64 = findMessageSecret(normalized.message);

		if (!secretB64) {
			return null;
		}

		const key = normalized.key || {};

		const senderJid = key.participant || targetKey.participant || key.remoteJid || targetKey.remoteJid;

		if (!senderJid) {
			return null;
		}

		return {
			messageSecret: Buffer.from(secretB64, 'base64'),
			senderJid,
		};
	} catch {
		return null;
	}
}

function secretEncTypeName(value) {
	if (typeof value === 'string') {
		return value;
	}

	try {
		return proto.Message.SecretEncryptedMessage.SecretEncType[value] ?? value;
	} catch {
		return value;
	}
}

function getSecretContext(type) {
	return SECRET_CONTEXT[type] || null;
}

function decryptSecretMessage(secretMsg, target, type) {
	try {
		const targetId = secretMsg?.targetMessageKey?.id;

		if (!targetId || !secretMsg?.encPayload || !secretMsg?.encIv || !target?.messageSecret) {
			return null;
		}

		const context = getSecretContext(type);

		if (!context) {
			return null;
		}

		const messageSecret = target.messageSecret;

		if (messageSecret.length !== 32) {
			return null;
		}

		const senderJid = target.senderJid;

		const info = Buffer.concat([Buffer.from(targetId, 'utf8'), Buffer.from(senderJid, 'utf8'), Buffer.from(senderJid, 'utf8'), Buffer.from(context, 'utf8')]);

		const key = crypto.hkdfSync('sha256', messageSecret, Buffer.alloc(0), info, 32);

		const encPayload = Buffer.from(secretMsg.encPayload, 'base64');
		const encIv = Buffer.from(secretMsg.encIv, 'base64');

		if (encIv.length !== 12 || encPayload.length < 16) {
			return null;
		}

		const authTag = encPayload.subarray(-16);
		const ciphertext = encPayload.subarray(0, -16);

		const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key), encIv);

		decipher.setAuthTag(authTag);

		const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

		const decoded = proto.Message.decode(plaintext);

		return proto.Message.toObject(decoded, {
			enums: Number,
			longs: Number,
			bytes: String,
			defaults: false,
		});
	} catch {
		return null;
	}
}

async function decryptChildMessage(crmstore, chat, msgObj) {
	const secrets = collectSecretMessages(msgObj);

	if (!secrets.length) {
		return {
			message: msgObj,
			fails: 0,
		};
	}

	let current = msgObj;
	let fails = 0;

	for (const secretMsg of secrets) {
		const targetKey = secretMsg?.targetMessageKey;

		if (!targetKey?.id) {
			fails++;
			continue;
		}

		const target = loadTargetSecret(crmstore, chat, targetKey);

		if (!target) {
			fails++;
			continue;
		}

		const type = secretEncTypeName(secretMsg.secretEncType);

		const decrypted = decryptSecretMessage(secretMsg, target, type);

		if (!decrypted) {
			fails++;
			continue;
		}

		current = replaceSecretEnvelope(current, secretMsg, decrypted);
	}

	return {
		message: current,
		fails,
	};
}

function replaceSecretEnvelope(node, targetSecret, decrypted) {
	if (!node || typeof node !== 'object') {
		return node;
	}

	if (node.secretEncryptedMessage === targetSecret) {
		return decrypted;
	}

	if (node.secretEncryptedMessage && sameSecretEnvelope(node.secretEncryptedMessage, targetSecret)) {
		return decrypted;
	}

	if (Array.isArray(node)) {
		return node.map((value) => replaceSecretEnvelope(value, targetSecret, decrypted));
	}

	const out = {
		...node,
	};

	for (const [key, value] of Object.entries(out)) {
		if (value && typeof value === 'object') {
			out[key] = replaceSecretEnvelope(value, targetSecret, decrypted);
		}
	}

	return out;
}

function sameSecretEnvelope(a, b) {
	return a?.targetMessageKey?.id === b?.targetMessageKey?.id && a?.encPayload === b?.encPayload && a?.encIv === b?.encIv && a?.secretEncType === b?.secretEncType;
}

function getParentKey(key, chat) {
	if (!key?.id) {
		return null;
	}

	return {
		id: key.id,
		remoteJid: key.remoteJid || chat,
		fromMe: !!key.fromMe,
		participant: key.participant,
		participantAlt: key.participantAlt,
	};
}

function matchesParentKey(keyObj, parentKey, chat) {
	if (!keyObj || !parentKey) {
		return false;
	}

	if (!keyObj.id || keyObj.id !== parentKey.id) {
		return false;
	}

	const keyRemoteJid = keyObj.remoteJid || keyObj.remoteJidAlt;
	const parentRemoteJid = parentKey.remoteJid || chat;

	if (keyRemoteJid && parentRemoteJid && keyRemoteJid !== parentRemoteJid) {
		return false;
	}

	return true;
}

async function findDirectChildren(crmstore, chat, parentId, parentSender, radius = 50, useProto = true) {
	const base = crmstore.db
		.prepare(
			`
			SELECT timestamp, data
			FROM messages
			WHERE id = ?
			AND chat = ?
			LIMIT 1
			`
		)
		.get(parentId, chat);

	if (!base) {
		return [];
	}

	let parentMessage;

	try {
		parentMessage = proto.WebMessageInfo.toObject(proto.WebMessageInfo.decode(base.data), {
			enums: Number,
			longs: Number,
			bytes: String,
			defaults: false,
		});
	} catch {
		return [];
	}

	const parentKey = getParentKey(parentMessage.key, chat);

	if (!parentKey) {
		return [];
	}

	const older = crmstore.db
		.prepare(
			`
			SELECT id, data
			FROM messages
			WHERE chat = ?
			AND timestamp <= ?
			ORDER BY timestamp DESC
			LIMIT ?
			`
		)
		.all(chat, base.timestamp, radius);

	const newer = crmstore.db
		.prepare(
			`
			SELECT id, data
			FROM messages
			WHERE chat = ?
			AND timestamp > ?
			ORDER BY timestamp ASC
			LIMIT ?
			`
		)
		.all(chat, base.timestamp, radius);

	const children = [];

	for (const row of [...older, ...newer]) {
		if (row.id === parentId) {
			continue;
		}

		let decoded;

		try {
			decoded = proto.WebMessageInfo.toObject(proto.WebMessageInfo.decode(row.data), {
				enums: Number,
				longs: Number,
				bytes: String,
				defaults: false,
			});
		} catch {
			continue;
		}

		const assocKey = decoded?.message?.messageContextInfo?.messageAssociation?.parentMessageKey;
		const matchedAssoc = matchesParentKey(assocKey, parentKey, chat);
		const matchedDeep = useProto ? collectDeepKeys(decoded?.message).some((key) => matchesParentKey(key, parentKey, chat)) : false;

		if (!matchedAssoc && !matchedDeep) {
			continue;
		}

		children.push(decoded);
	}

	return children;
}

async function buildChildTree(crmstore, chat, parentId, parentSender, radius = 50, depth = 0, maxDepth = 5, visited = new Set(), useProto = true, stats = { fails: 0 }) {
	if (depth >= maxDepth) {
		return [];
	}

	const visitKey = `${chat}:${parentId}:${serializeSender(parentSender)}`;

	if (visited.has(visitKey)) {
		return [];
	}

	visited.add(visitKey);

	const rawChildren = await findDirectChildren(crmstore, chat, parentId, parentSender, radius, useProto);

	const result = [];

	for (const rawChild of rawChildren) {
		const normalized = await normalizeMessage(rawChild, crmstore, chat);
		const decrypted = await decryptChildMessage(crmstore, chat, normalized.message);

		stats.fails += decrypted.fails;

		const finalRaw = {
			...normalized,
			message: decrypted.message,
		};

		const msg = unwrapAssociatedChild(finalRaw);

		if (!msg?.key?.id || !msg?.message) {
			continue;
		}

		const childId = msg.key.id;
		const childSender = getSenderIdentity(msg.key);
		const childNode = loadBestNode(crmstore, childId, chat, msg);
		const relayOptions = getRelayOptions(childNode);
		const children = await buildChildTree(crmstore, chat, childId, childSender, radius, depth + 1, maxDepth, visited, useProto, stats);

		result.push({
			raw: finalRaw,
			node: childNode,
			msg,
			relayOptions,
			children,
		});
	}

	return result;
}

function serializeSender(sender) {
	if (!sender) {
		return '';
	}

	if (sender.me) {
		return 'me';
	}

	return [...sender.jids].sort().join(',');
}

async function relayChildTree(conn, chat, nodes, parentId) {
	for (const node of nodes) {
		const message = structuredClone(node.msg.message);
		const assoc = message?.messageContextInfo?.messageAssociation;

		if (assoc?.parentMessageKey) {
			assoc.parentMessageKey.id = parentId;
			assoc.parentMessageKey.remoteJid = chat;
			assoc.parentMessageKey.fromMe = true;
		}

		const protocolKeys = collectProtocolKeys(message);

		for (const key of protocolKeys) {
			key.id = parentId;
			key.remoteJid = chat;
			key.fromMe = true;
		}

		const options = {
			...node.relayOptions,
		};

		const newChildId = await conn.relayMessage(chat, message, options);

		await relayChildTree(conn, chat, node.children, newChildId);
	}
}

function collectProtocolKeys(node, depth = 0, maxDepth = 12, out = []) {
	if (!node || typeof node !== 'object' || depth > maxDepth) {
		return out;
	}

	if (node.protocolMessage?.key) {
		out.push(node.protocolMessage.key);
	}

	for (const value of Object.values(node)) {
		if (value && typeof value === 'object') {
			collectProtocolKeys(value, depth + 1, maxDepth, out);
		}
	}

	return out;
}

function filterAdditionalNodes(nodes) {
	return (nodes || []).filter((v) => !ignoredTags.has(v?.tag));
}

function getRelayOptions(node = null) {
	const additionalAttributes = getNodeAttributes(node);
	const additionalNodes = filterAdditionalNodes(getNodeContent(node));

	const options = {};

	if (Object.keys(additionalAttributes).length) {
		options.additionalAttributes = additionalAttributes;
	}

	if (additionalNodes.length) {
		options.additionalNodes = additionalNodes;
	}

	return options;
}

function countTree(nodes) {
	return nodes.reduce((sum, node) => sum + 1 + countTree(node.children), 0);
}

function attachChildren(base, tree) {
	if (!tree.length) {
		return base;
	}

	return {
		...base,
		__children: tree.map((node) => {
			const child = attachChildren(node.raw, node.children);

			if (node.node) {
				return {
					...child,
					__node: node.node,
				};
			}

			return child;
		}),
	};
}

function unwrapAssociatedChild(msg) {
	const contextInfo = msg?.message?.messageContextInfo;
	const inner = msg?.message?.associatedChildMessage?.message;

	if (!inner) {
		return msg;
	}

	return {
		...msg,
		message: {
			...inner,
			messageContextInfo: contextInfo,
		},
	};
}

function findBlockEnd(str, openIndex) {
	let depth = 0;

	for (let i = openIndex; i < str.length; i++) {
		if (str[i] === '{') {
			depth++;
		}

		if (str[i] === '}') {
			depth--;

			if (depth === 0) {
				return i;
			}
		}
	}

	return -1;
}

function injectKeyBlock(snippet, marker, parentIdExpr) {
	const start = snippet.indexOf(marker);

	if (start === -1) {
		return snippet;
	}

	const braceIndex = start + marker.length - 1;
	const end = findBlockEnd(snippet, braceIndex);

	if (end === -1) {
		return snippet;
	}

	const indentMatch = snippet.slice(0, start).match(/([ \t]*)$/);
	const indent = indentMatch ? indentMatch[1] : '';

	const replacement = `${marker.slice(0, -1)}{
${indent}  remoteJid: m.chat,
${indent}  fromMe: true,
${indent}  id: ${parentIdExpr}
${indent}}`;

	return snippet.slice(0, start) + replacement + snippet.slice(end + 1);
}

function injectParentKey(childSnippet, parentIdExpr = 'newParentId') {
	return injectKeyBlock(childSnippet, 'parentMessageKey: {', parentIdExpr);
}

function injectTargetKey(childSnippet, parentIdExpr = 'newParentId') {
	return injectKeyBlock(childSnippet, 'targetMessageKey: {', parentIdExpr);
}

function injectProtocolKey(childSnippet, parentIdExpr = 'newParentId') {
	const marker = 'protocolMessage: {';
	const start = childSnippet.indexOf(marker);

	if (start === -1) {
		return childSnippet;
	}

	const braceIndex = start + marker.length - 1;
	const blockEnd = findBlockEnd(childSnippet, braceIndex);

	if (blockEnd === -1) {
		return childSnippet;
	}

	const before = childSnippet.slice(0, start);
	const block = childSnippet.slice(start, blockEnd + 1);
	const after = childSnippet.slice(blockEnd + 1);
	const patchedBlock = injectKeyBlock(block, 'key: {', parentIdExpr);

	return before + patchedBlock + after;
}

function buildChildScript(nodes, parentVar, path = []) {
	const blocks = [];

	nodes.forEach((node, i) => {
		const varName = `id_${[...path, i].join('_')}`;
		const rawChildSnippet = stringifySnippet(node.msg.message);

		let childSnippet = injectParentKey(rawChildSnippet, parentVar);

		childSnippet = injectProtocolKey(childSnippet, parentVar);
		childSnippet = injectTargetKey(childSnippet, parentVar);

		const childOptions = stringifySnippet(node.relayOptions);

		blocks.push(
			`const ${varName} = await conn.relayMessage(
  m.chat,
  ${indentBlock(childSnippet)},
  ${indentBlock(childOptions)}
);`
		);

		if (node.children.length) {
			blocks.push(...buildChildScript(node.children, varName, [...path, i]));
		}
	});

	return blocks;
}

/** A real plugin file for `.crm3 plugin`, with Buffers kept as Buffers. */
function buildPluginSource({ pluginName, category, type, payload, options }) {
	const literal = (obj) =>
		JSON.stringify(
			obj,
			(key, value) => {
				if (Buffer.isBuffer(value)) return { __b64: value.toString('base64') };
				if (value?.type === 'Buffer' && Array.isArray(value.data)) {
					return { __b64: Buffer.from(value.data).toString('base64') };
				}
				return value;
			},
			2
		);

	return `/**
 * ${pluginName}.js — exported from .crm3 on ${new Date().toISOString().slice(0, 10)}.
 * Captured payload: ${type}
 */
const RAW = ${literal(payload)};

const OPTIONS = ${literal(options)};

/** Base64 markers come back as Buffers, so media keys stay usable. */
const revive = (value) =>
	JSON.parse(JSON.stringify(value), (_key, v) =>
		v && typeof v === 'object' && typeof v.__b64 === 'string' ? Buffer.from(v.__b64, 'base64') : v
	);

export default {
	name: '${pluginName}',
	category: '${category}',
	description: 'Relay the captured ${type} payload.',
	cooldown: 3000,
	execute: async ({ sock, m }) => {
		const id = await sock.relayMessage(m.from, revive(RAW), revive(OPTIONS));
		return m.reply(id);
	},
};
`;
}

function buildRelayScript(snippetMessage, options, childTree) {
	if (!childTree.length) {
		return `=> conn.relayMessage(
  m.chat,
  ${indentBlock(snippetMessage)},
  ${indentBlock(options)}
)`;
	}

	const parentBlock = `const newParentId = await conn.relayMessage(
  m.chat,
  ${indentBlock(snippetMessage)},
  ${indentBlock(options)}
);`;

	const childBlocks = buildChildScript(childTree, 'newParentId');

	return '> ' + [parentBlock, ...childBlocks, 'return newParentId;'].join('\n\n');
}

function getTimestampFromMessage(message) {
	if (!message) return 0;

	if (typeof message.messageTimestamp === 'number') {
		return message.messageTimestamp;
	}

	if (typeof message.messageTimestamp === 'object' && message.messageTimestamp !== null) {
		return Number(message.messageTimestamp.low ?? message.messageTimestamp);
	}

	return 0;
}

function getReferenceMessage(m, crmstore) {
	const chat = m.quoted?.chat || m.chat;
	const messageId = m.quoted?.id;

	if (messageId) {
		const row = crmstore.db
			.prepare(
				`
				SELECT timestamp
				FROM messages
				WHERE id = ?
				AND chat = ?
				LIMIT 1
				`
			)
			.get(messageId, chat);

		if (row) {
			return {
				chat,
				timestamp: Number(row.timestamp) || 0,
			};
		}
	}

	return {
		chat,
		timestamp: getTimestampFromMessage(m) || Math.floor(Date.now() / 1000),
	};
}

function getLastChatRows(crmstore, m, limit) {
	const reference = getReferenceMessage(m, crmstore);

	if (!reference.timestamp) {
		return [];
	}

	return crmstore.db
		.prepare(
			`
			SELECT rowid, id, chat, sender, timestamp, data
			FROM messages
			WHERE chat = ?
			AND timestamp <= ?
			ORDER BY timestamp DESC, rowid DESC
			LIMIT ?
			`
		)
		.all(reference.chat, reference.timestamp, limit)
		.reverse();
}

function getMessageType(message) {
	if (!message) return '-';

	return Object.keys(message).find((v) => !['messageContextInfo', 'senderKeyDistributionMessage'].includes(v)) || '-';
}

function getPreviewText(message) {
	if (!message) return '-';

	if (typeof message.conversation === 'string') {
		return message.conversation;
	}

	if (message.extendedTextMessage?.text) {
		return message.extendedTextMessage.text;
	}

	if (message.imageMessage) {
		return message.imageMessage.caption ? `📷 ${message.imageMessage.caption}` : '📷 Image';
	}

	if (message.videoMessage) {
		return message.videoMessage.caption ? `🎥 ${message.videoMessage.caption}` : '🎥 Video';
	}

	if (message.audioMessage) {
		return '🎵 Audio';
	}

	if (message.stickerMessage) {
		return '🎨 Sticker';
	}

	if (message.documentMessage) {
		return message.documentMessage.fileName || '📄 Document';
	}

	if (message.reactionMessage) {
		return `💬 Reaction ${message.reactionMessage.text || ''}`.trim();
	}

	if (message.protocolMessage) {
		const type = message.protocolMessage.type;

		if (type === proto.Message.ProtocolMessage.Type.REVOKE) {
			return '🗑️ Revoke';
		}

		if (type === proto.Message.ProtocolMessage.Type.MESSAGE_EDIT) {
			return '✏️ Edit';
		}

		return `⚙️ Protocol ${type}`;
	}

	if (message.secretEncryptedMessage) {
		return '🔐 SecretEncryptedMessage';
	}

	return getMessageType(message);
}

function getDisplaySender(message, row) {
	const key = message?.key || {};

	if (key.fromMe) {
		return 'Me';
	}

	return key.participantAlt || key.participant || row?.sender || key.remoteJid || 'Unknown';
}

function formatTimestamp(timestamp) {
	if (!timestamp) return '--:--:--';

	const date = new Date(Number(timestamp) * 1000);

	if (Number.isNaN(date.getTime())) {
		return '--:--:--';
	}

	return new Intl.DateTimeFormat('en-GB', {
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hour12: false,
		timeZone: 'Africa/Accra',
	}).format(date);
}

function formatLastChat(rows) {
	const lines = [`╭─〔 LAST CHAT • ${rows.length} MESSAGES 〕`, '│'];

	for (let i = 0; i < rows.length; i++) {
		const row = rows[i];

		let message;

		try {
			message = proto.WebMessageInfo.toObject(proto.WebMessageInfo.decode(row.data), {
				enums: Number,
				longs: Number,
				bytes: String,
				defaults: false,
			});
		} catch {
			message = null;
		}

		const type = getMessageType(message?.message);
		const sender = getDisplaySender(message, row);
		const preview = getPreviewText(message?.message);

		lines.push(`│ ${String(i + 1).padStart(2, '0')}  ${formatTimestamp(row.timestamp)}  ${sender}`);
		lines.push(`│     ${type} • #${row.rowid}`);
		lines.push(`│     ${String(preview).replace(/\n/g, ' ').slice(0, 180)}`);

		if (i !== rows.length - 1) {
			lines.push('│');
		}
	}

	lines.push('│');
	lines.push(`╰─ ${rows[0]?.chat || '-'}`);

	return lines.join('\n');
}

function stringify(obj) {
	return JSON.stringify(
		obj,
		(key, value) => {
			if (Buffer.isBuffer(value)) {
				return value.toString('base64');
			}

			if (value?.type === 'Buffer' && Array.isArray(value.data)) {
				return Buffer.from(value.data).toString('base64');
			}

			return value;
		},
		2
	);
}

function indentBlock(str, level = 1) {
	const pad = '  '.repeat(level);

	return str
		.split('\n')
		.map((line, i) => (i === 0 ? line : pad + line))
		.join('\n');
}

function stringifySnippet(obj) {
	const raws = [];

	const json = JSON.stringify(
		obj,
		(key, value) => {
			if (key === 'unifiedResponse' && value && typeof value === 'object' && typeof value.data === 'string') {
				try {
					const decoded = Buffer.from(value.data, 'base64').toString('utf8');
					const parsed = JSON.parse(decoded);
					const id = raws.length;

					raws.push(`Buffer.from(JSON.stringify(${JSON.stringify(parsed, null, 2)})).toString('base64')`);

					return {
						data: `__RAW_${id}__`,
					};
				} catch {}
			}

			if (key === 'buttonParamsJson' && typeof value === 'string') {
				try {
					const parsed = JSON.parse(value);
					const id = raws.length;

					raws.push(`JSON.stringify(${JSON.stringify(parsed, null, 2)})`);

					return `__RAW_${id}__`;
				} catch {}
			}

			if (Buffer.isBuffer(value)) {
				return value.toString('base64');
			}

			if (value?.type === 'Buffer' && Array.isArray(value.data)) {
				return Buffer.from(value.data).toString('base64');
			}

			return value;
		},
		2
	);

	let code = json.replace(/^(\s*)"([^"]+)":/gm, (_, indent, key) => `${indent}${key}:`);

	code = code
		.split('\n')
		.map((line) => {
			const match = line.match(/^(\s*).*"__RAW_(\d+)__"/);

			if (!match) {
				return line;
			}

			const [, indent, id] = match;

			const block = raws[Number(id)]
				.split('\n')
				.map((l, i) => (i === 0 ? l : indent + l))
				.join('\n');

			return line.replace(`"__RAW_${id}__"`, block);
		})
		.join('\n');

	return code;
}

function capitalize(str) {
	return str.charAt(0).toUpperCase() + str.slice(1);
}

const SUB_MODES = new Set(['forward', 'clone', 'snip', 'payload', 'info', 'code', 'addfile', 'plugin']);

/** `.crm3 <word>` → the mode this port already speaks, or a new one. */
const SUB_MODE_TO_MODE = {
	help: { mode: 'help' },
	listfile: { mode: 'listfile' },
	delfile: { mode: 'delfile' },
	addfile: { mode: 'addfile' },
	relay: { mode: 'relay' },
	forward: { mode: 'forward' },
	clone: { mode: 'clone' },
	show: { mode: 'crm' },
	js: { mode: 'crm' },
	json: { mode: 'insp', text: '-raw -file' },
	payload: { mode: 'payload' },
	info: { mode: 'info' },
	snip: { mode: 'snip' },
	rich: { mode: 'crm2' },
	code: { mode: 'code' },
	plugin: { mode: 'plugin' },
	raw: { mode: 'raw' },
};

const MODE_BY_COMMAND = {
  crm3: 'crm',
  crm3btn: 'crm2',
  insp3: 'insp',
  adn3: 'adn',
  relay3: 'relay',
  lastchat3: 'lastchat',
};

function toMotherQuotedInfo(quoted, m) {
  const message = quoted?.message || quoted?.msg || quoted?.fakeObj?.message;
  if (!message || typeof message !== 'object' || Object.keys(message).length === 0) {
    return quoted?.fakeObj || null;
  }

  const key = quoted.key || quoted.fakeObj?.key || {};
  return {
    ...(quoted.fakeObj || {}),
    key: {
      ...key,
      id: key.id || quoted.id,
      remoteJid: key.remoteJid || quoted.chat || m.from,
      participant: key.participant || quoted.sender || quoted.participant,
    },
    message,
    messageTimestamp: quoted.messageTimestamp || Math.floor(Date.now() / 1000),
  };
}

function adaptMotherMessage(m) {
  const quoted = m.quoted ? new Proxy(m.quoted, {
    get(target, key, receiver) {
      if (key === 'chat') return target.chat || m.from;
      if (key === 'id') return target.id || target.key?.id;
      if (key === 'fakeObj') return target.fakeObj || toMotherQuotedInfo(target, m);
      return Reflect.get(target, key, receiver);
    },
  }) : m.quoted;

  return new Proxy(m, {
    get(target, key, receiver) {
      if (key === 'chat') return target.chat || target.from;
      if (key === 'quoted') return quoted;
      if (key === 'getQuotedObj' && typeof target.getQuotedObj !== 'function') {
        return async () => toMotherQuotedInfo(target.quoted, target);
      }
      return Reflect.get(target, key, receiver);
    },
  });
}

export default {
  name: 'crm3',
  aliases: ['crm3btn', 'insp3', 'adn3', 'relay3', 'lastchat3'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { owner: true },
  execute: async ({ m, sock, args, commandName }) => {
    bindCrmStore(sock);
    const cmd = String(commandName || 'crm3').toLowerCase();
    const words = Array.isArray(args) ? args : String(args || '').trim().split(/\s+/).filter(Boolean);

    // Sub-modes hang off the base command only: the aliases keep their own
    // long-standing behaviour (.relay3, .insp3, .crm3btn, ...).
    const sub = cmd === 'crm3' ? String(words[0] || '').toLowerCase() : '';
    const mapped = SUB_MODE_TO_MODE[sub];
    if (mapped) {
      const rest = mapped.text ?? words.slice(1).join(' ');
      return motherHandler(adaptMotherMessage(m), { conn: sock, text: rest, command: mapped.mode });
    }

    const mode = MODE_BY_COMMAND[cmd] || 'crm';
    const text = Array.isArray(args) ? args.join(' ') : String(args || '');
    return motherHandler(adaptMotherMessage(m), { conn: sock, text, command: mode });
  },
};
