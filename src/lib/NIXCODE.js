/**
 * Do not remove this watermark.
 *
 * NIXCODE - Advanced WhatsApp Interactive Message Builder
 * Built for creating buttons, carousels, native flows,
 * and AI rich response payloads using Baileys with
 * fluent chaining, flexible payload customization,
 * and scalable architecture for modern bot development.
 *
 * Runtime:
 * - Baileys: @whiskeysockets/baileys (latest)
 *
 * Created by Nixel
 * Contributors: ~ Ahmad tumbuh kembang
 *
 * WhatsApp: wa.me/6282139672290
 * Channel: https://whatsapp.com/channel/0029VbCV1ck8fewpdNb2TY2k
 *
 * Copyright (c) 2026 Nixel
 *
 * Permission is granted to use and modify this library
 * for personal or commercial projects.
 *
 * Reuploading, reselling, relicensing, or redistributing
 * this library as a standalone product is prohibited.
 *
 * Do not claim this project as your own original work.
 */

const VERSION = '4.5';

// ─── NEXORA-MD adaptation (vendored 2026-09-13) ──────────────────────────────
// Vendored verbatim from Moonson lib/NIXCODE.js v4.5 (Nixel, header above).
// Only two functional differences, both documented here:
//   1. `sharp` is imported lazily inside AIRich.resize() — NEXORA does not
//      install sharp and resize() is not used by the rich-response path.
//   2. AIRich.send() runs the built content through
//      generateWAMessageFromContent before relayMessage (raw baileys
//      relayMessage expects a generated WAMessage; Moonson's socket wrapper
//      did this internally).
// Everything else — including the AIRich GenAI rich-response builder used by
// Moonson's .ping (addProduct/addText/addTip/addSuggest) and .facebookdl
// (addVideo/addText/addTip) — is untouched upstream code.
// ─────────────────────────────────────────────────────────────────────────────

import { generateWAMessageFromContent, prepareWAMessageMedia } from 'baileys';
import crypto from 'crypto';

/**
 * Verification block carried by the media-carrying cards that actually paint.
 *
 * Copied verbatim from a working payload (Hoshino Ai Bot's play4). It is not a
 * real signature: the certificate chain is a marker string plus filler. The
 * client does not verify it, but it does expect the field to be present before
 * it will render a bot-authored card with a media mutation, so it rides along
 * with the legacy media envelope only. Text-only rich responses never include
 * it.
 */
const JARVIS_VERIFICATION_METADATA = {
	proofs: [
		{
			version: 1,
			useCase: 1,
			signature: 'TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC44LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YSBh84VCMGDb0A==',
			certificateChain: [
				'TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC44LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGH+0+qEOqOUS7aa4HTqlLyLgQoxFpwsaoNISNme8hLoLid/dEojKFfjgjYAt93z9EgjzZTJmggWNgkuN13XzchC56P1KYj07CtC2khUuzW/4f2EyJbb4mXFL/SS12RcSKtrPE0qb16jYjghI7JbuFBUjKYcL7e9MLQUoLae64I/LHAQMS0l9rYkxmvN31IWhKzBh6Yex6UVUnfvYHBhA+XR/9slL0GZD8tiypjoNg/8ymjQ1uk54I/uywINRH9b3emhLCcGsg+QIjB0Llt+j/tCZPRux7GHN889Z6G3cp4hGjlvZ35zPJz8/gfzXbMUBIJJQYRuv5zVvMsu/9UeRt6KLh/HI6j7jA0Kv/b1vWOvSVrYQ2y1OlucG8A1QxQhqYDGEp6kQBWHrrtDD7qVcVufX1lxHTa6TCQumm8KYfoktBDgdzhD/kNASYLSBv95RiBMNwhDEo097JfiNpc0ljW/v9eM8gDDSqPNLG3NiZpeXpWrTJ4f2iep2CZUgZOQkav3quc5o2Ipt3dGTeW4nE1ICTQTt9NlOkGMjcGNa1D12WKDTPp9L7hkbTR2Gy89g3auyis9hufsCPDFGJXCCZaw3WQIKYuiLomi2/mXW3OaG8icc1GnDvFpHmw4flaj1CEicQca2+S+dtpFrY/Ot/7RQBhFSf+4jvbZ7HQPcB2ks9Ydly9+yIK8oU6yBImZb4KHWP3YtwP+SryOD76MEYgfRcq3LJQsQsFh1zMZpdRIIAITnAS8XyKot2P29YCEydhceA3WJbIqoIVir5044MTCT0VUUjjohhYQSQojEne12jTuWYwT5uecrKb1Ki18TnZLUM089OiCnxds',
				'TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC44LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGHJxuw1RAWXh9krAb1md16gmHLgjP4ndVvQzc60Xe224NKDKssoHaochU6cP05scCbRYgctqAA67APzgBpxonqyco95rXIxGOvfsJkjP9auEj+9FYIAZ+qYwqRUdlBj6rxC43B8s3xL6vKGEHStPCc1HfyT464ufd92b3xAXTC4BVzQonOnXprjQBb+ZZunW84HeXg2I5RQvlJkGpi652E/9akRCrGyFAOyT0ZfHqji+49JkGZjTPaP5a/3n1aISBJTDjHqfH6lB2Aszrfvm9FxvwFj5TsP7WG7g20RdVO7OGJxSpsgn8tULHJ8opBOdEmt1jn0K3GASVs/TzMX3F6UdKmuDSGb90O/WQgQQTy7NXxiitQaDrwKO5s2EZzY79Xe0gYP8uF4O4FxWSbnFmAM4YxZnKeFMOF+GUvquvSNXZh++8q1f4UKGz50NAYmAhRsSY223n4K7B+fsn5HvYq/c68jdDFxeW7FJYgSKGCVZlSZC7VVwiOyH0Vc8wVgOq/mcHOy9BSFwW3AJloGchNldfNCEqp5NBuguC3ch9SkF0VdQJt+HniICYuz29dqMfTVf14A2ucTmipHhndkXRyIQ4l9nrKKMZkhZnG3greuJhuPUrAny4WIWfBpqVGGBN5lVzCeM/NWXgNBu+D1adnn5bvMWcF4+w2zUpmy3oFEH6YVXxCkO1M+ht8Clo8Acp0WhJEnqbPTR5LUarYP4sf5id7CywEZW70DPUmDF9yfs8as61/+KPkrFWqhuzbBARu7h5d4A4lLlT/nFj+KISNIbHSrVzmhSeIkYH6yOgpJggoGbgdMNGFSAEr1ZocJ4LHZjU3fIyCXVyItRECMAOpUVsm6jsWo0l+XbSTMvIz4tR6LknAJrbxunExD25AXPv5an147TZx3jFvEMt+LbGlXMR2R5/ooZO1HuMvs9+0TtdKeCz9XCxfOAJIyQxlL4/HTZ4hQGFTNazoKaBO7fNiD3VS3JmJJY2fE/vmal9tUvuf9fK4PALS77nB1+5VpDsNqNrdRvsImR7GJ5+n+XZq5ZHeW6S1Mbiq1/4Cd2N6YUHbDwxQr+NEdyIqnQDPmx1fUWzM1BdqvvinDllrieSf3gbw2Egwe7VIEuA==',
			],
		},
	],
};

function extractIE(text, { extract = true, hyperlink = true, citation = true, latex = true } = {}) {
	if (!extract) {
		return {
			text,
			ie: [],
		};
	}
	let ie = [],
		result = '',
		last = 0,
		citation_index = 1,
		hyperlink_index = 0,
		latex_index = 0,
		stack = [];
	for (let i = 0; i < text.length; i++) {
		if (text[i] == '[' && text[i - 1] != '\\') {
			stack.push(i);
		} else if (text[i] == ']' && (text[i + 1] == '(' || text[i + 1] == '<')) {
			let start = stack.pop();
			if (start == null) continue;
			let open = text[i + 1],
				close = open == '(' ? ')' : '>',
				type = open == '(' ? 'link' : 'latex',
				end = i + 2,
				depth = 1;
			while (end < text.length && depth) {
				if (text[end] == open && text[end - 1] != '\\') depth++;
				else if (text[end] == close && text[end - 1] != '\\') depth--;
				end++;
			}
			if (depth) continue;
			let raw = text.slice(start + 1, i).trim(),
				url = text.slice(i + 2, end - 1).trim(),
				key,
				tag,
				data;
			if (type == 'latex') {
				if (!latex) continue;
				let [txt = '', width = null, height = null, font_height = null, padding = null] = raw.split('|');
				key = `\u004E\u0049\u0058\u0045\u004C_LATEX_${latex_index++}`;
				tag = `{{${key}}}${txt || 'image'}{{/${key}}}`;
				data = {
					type: 'latex',
					ie: {
						key,
						text: txt,
						url,
						width,
						height,
						font_height,
						padding,
					},
				};
			} else if (raw) {
				if (!hyperlink) continue;
				key = `\u004E\u0049\u0058\u0045\u004C_HYPERLINK_${hyperlink_index++}`;
				tag = `{{${key}}}${url}{{/${key}}}`;
				data = {
					type: 'hyperlink',
					ie: {
						key,
						text: raw,
						url,
					},
				};
			} else {
				if (!citation) continue;
				key = `\u004E\u0049\u0058\u0045\u004C_CITATION_${citation_index - 1}`;
				tag = `{{${key}}}${url}{{/${key}}}`;
				data = {
					type: 'citation',
					ie: {
						reference_id: citation_index++,
						key,
						text: '',
						url,
					},
				};
			}
			result += text.slice(last, start) + tag;
			last = end;
			ie.push(data);
			i = end - 1;
		}
	}
	result += text.slice(last);
	return {
		text: result,
		ie,
	};
}

class BaseBuilder {
	constructor() {
		this._title = '';
		this._subtitle = '';
		this._body = '';
		this._footer = '';
		this._contextInfo = {};
		this._extraPayload = {};
	}

	setTitle(title) {
		if (typeof title !== 'string') {
			throw new TypeError('Title must be a string');
		}
		this._title = title;
		return this;
	}

	setSubtitle(subtitle) {
		if (typeof subtitle !== 'string') {
			throw new TypeError('Subtitle must be a string');
		}
		this._subtitle = subtitle;
		return this;
	}

	setBody(body) {
		if (typeof body !== 'string') {
			throw new TypeError('Body must be a string');
		}
		this._body = body;
		return this;
	}

	setFooter(footer) {
		if (typeof footer !== 'string') {
			throw new TypeError('Footer must be a string');
		}
		this._footer = footer;
		return this;
	}

	setContextInfo(obj) {
		if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
			throw new TypeError('ContextInfo must be a plain object');
		}

		this._contextInfo = obj;
		return this;
	}

	addPayload(obj) {
		if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
			throw new TypeError('Payload must be a plain object');
		}

		Object.assign(this._extraPayload, obj);

		return this;
	}

	static async resize(buffer, x, y, fit = 'cover') {
		const sharp = (await import('sharp')).default;
		return await sharp(buffer)
			.resize(x, y, {
				fit,
				position: 'center',
				background: { r: 0, g: 0, b: 0, alpha: 0 },
			})
			.png()
			.toBuffer();
	}

	static async fetchBuffer(url, options = {}, config = {}) {
		try {
			let response = await fetch(url, options);
			if (!response.ok) throw Error(`HTTP ${response.status}`);
			return Buffer.from(await response.arrayBuffer());
		} catch (error) {
			if (config.silent) return Buffer.alloc(0);
			throw error;
		}
	}
}

class Button extends BaseBuilder {
	#client;

	constructor(client) {
		super();
		if (!client) {
			throw new Error('Socket is required');
		}
		this.#client = client;

		this._buttons = [];
		this._data;
		this._currentSelectionIndex = -1;
		this._currentSectionIndex = -1;
		this._params = {};
	}

	setVideo(path, options = {}) {
		if (!path) throw new Error('Url or buffer needed');
		Buffer.isBuffer(path) ? (this._data = { video: path, ...options }) : (this._data = { video: { url: path }, ...options });
		return this;
	}

	setImage(path, options = {}) {
		if (!path) throw new Error('Url or buffer needed');
		Buffer.isBuffer(path) ? (this._data = { image: path, ...options }) : (this._data = { image: { url: path }, ...options });
		return this;
	}

	setDocument(path, options = {}) {
		if (!path) throw new Error('Url or buffer needed');
		Buffer.isBuffer(path) ? (this._data = { document: path, ...options }) : (this._data = { document: { url: path }, ...options });
		return this;
	}

	setMedia(obj) {
		if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
			throw new TypeError('Media must be a plain object');
		}

		this._data = obj;
		return this;
	}

	clearButtons() {
		this._buttons = [];
		return this;
	}

	setParams(obj) {
		this._params = obj;
		return this;
	}

	addButton(name, params) {
		this._buttons.push({
			name,
			buttonParamsJson: typeof params === 'string' ? params : JSON.stringify(params),
		});

		return this;
	}

	makeRow(header = '', title = '', description = '', id = '') {
		if (this._currentSelectionIndex === -1 || this._currentSectionIndex === -1) {
			throw new Error('You need to create a selection and a section first');
		}
		const buttonParams = JSON.parse(this._buttons[this._currentSelectionIndex].buttonParamsJson);
		buttonParams.sections[this._currentSectionIndex].rows.push({ header, title, description, id });
		this._buttons[this._currentSelectionIndex].buttonParamsJson = JSON.stringify(buttonParams);
		return this;
	}

	makeSection(title = '', highlight_label = '') {
		if (this._currentSelectionIndex === -1) {
			throw new Error('You need to create a selection first');
		}
		const buttonParams = JSON.parse(this._buttons[this._currentSelectionIndex].buttonParamsJson);
		buttonParams.sections.push({ title, highlight_label, rows: [] });
		this._currentSectionIndex = buttonParams.sections.length - 1;
		this._buttons[this._currentSelectionIndex].buttonParamsJson = JSON.stringify(buttonParams);
		return this;
	}

	addSelection(title, options = {}) {
		this._buttons.push({ ...options, name: 'single_select', buttonParamsJson: JSON.stringify({ title, sections: [] }) });
		this._currentSelectionIndex = this._buttons.length - 1;
		this._currentSectionIndex = -1;
		return this;
	}

	addReply(display_text = '', id = '', options = {}) {
		this._buttons.push({
			name: 'quick_reply',
			buttonParamsJson: JSON.stringify({
				display_text,
				id,
				...options,
			}),
		});
		return this;
	}

	addCall(display_text = '', id = '', options = {}) {
		this._buttons.push({
			name: 'cta_call',
			buttonParamsJson: JSON.stringify({
				display_text,
				id,
				...options,
			}),
		});
		return this;
	}

	addReminder(display_text = '', id = '', options = {}) {
		this._buttons.push({
			name: 'cta_reminder',
			buttonParamsJson: JSON.stringify({
				display_text,
				id,
				...options,
			}),
		});
		return this;
	}

	addCancelReminder(display_text = '', id = '', options = {}) {
		this._buttons.push({
			name: 'cta_cancel_reminder',
			buttonParamsJson: JSON.stringify({
				display_text,
				id,
				...options,
			}),
		});
		return this;
	}

	addAddress(display_text = '', id = '', options = {}) {
		this._buttons.push({
			name: 'address_message',
			buttonParamsJson: JSON.stringify({
				display_text,
				id,
				...options,
			}),
		});
		return this;
	}

	addLocation(options = {}) {
		this._buttons.push({
			name: 'send_location',
			buttonParamsJson: JSON.stringify(options),
		});
		return this;
	}

	addUrl(display_text = '', url = '', webview_interaction = false, options = {}) {
		this._buttons.push({
			...options,
			name: 'cta_url',
			buttonParamsJson: JSON.stringify({
				display_text,
				url,
				webview_interaction,
				...options,
			}),
		});
		return this;
	}

	addCopy(display_text = '', copy_code = '', options = {}) {
		this._buttons.push({
			name: 'cta_copy',
			buttonParamsJson: JSON.stringify({
				display_text,
				copy_code,
				...options,
			}),
		});
		return this;
	}

	static paramsList = {
		limited_time_offer: {
			text: 'string',
			url: 'string',
			copy_code: 'string',
			expiration_time: 'number',
		},
		bottom_sheet: {
			in_thread_buttons_limit: 'number',
			divider_indices: ['number'],
			list_title: 'string',
			button_title: 'string',
		},
		tap_target_configuration: {
			title: 'string',
			description: 'string',
			canonical_url: 'string',
			domain: 'string',
			buttonIndex: 'number',
		},
	};

	async toCard() {
		return {
			body: {
				text: this._body,
			},
			footer: {
				text: this._footer,
			},
			header: {
				title: this._title,
				subtitle: this._subtitle,
				hasMediaAttachment: !!this._data,
				...(this._data
					? await prepareWAMessageMedia(this._data, { upload: this.#client.waUploadToServer }).catch((e) => {
							if (String(e).includes('Invalid media type')) return this._data;
							throw e;
						})
					: {}),
			},
			nativeFlowMessage: {
				messageParamsJson: JSON.stringify(this._params),
				buttons: this._buttons,
			},
		};
	}

	async build(jid, { ...options } = {}) {
		const message = await this.toCard();

		return generateWAMessageFromContent(
			jid,
			{
				...this._extraPayload,
				interactiveMessage: {
					...message,
					contextInfo: this._contextInfo,
				},
			},
			{ ...options }
		);
	}

	async send(jid, { ...options } = {}) {
		const msg = await this.build(jid, options);

		await this.#client.relayMessage(msg.key.remoteJid, msg.message, {
			messageId: msg.key.id,
			additionalNodes: [
				{
					tag: 'biz',
					attrs: {},
					content: [
						{
							tag: 'interactive',
							attrs: { type: 'native_flow', v: '1' },
							content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
						},
					],
				},
			],
			...options,
		});
		return msg;
	}
}

class ButtonV2 extends BaseBuilder {
	#client;

	constructor(client) {
		super();
		if (!client) {
			throw new Error('Socket is required');
		}

		this.#client = client;
		this._image;
		this._data;
		this._buttons = [];
	}

	addButton(displayText = '', buttonId = crypto.randomUUID()) {
		this._buttons.push({
			buttonId,
			buttonText: { displayText },
			type: 1,
		});
		return this;
	}

	addRawButton(obj) {
		if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
			throw new TypeError('Buttons must be a plain object');
		}

		this._buttons.push(obj);
		return this;
	}

	setThumbnail(path) {
		if (!path) throw new Error('Url or buffer needed');
		this._image = path;
		return this;
	}

	setMedia(obj) {
		if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
			throw new TypeError('Media must be a plain object');
		}

		this._data = obj;
		return this;
	}

	async build(jid, { ...options } = {}) {
		// NEXORA patch: a buttonsMessage location header without a jpegThumbnail
		// renders blank. Default to the same brand image the menu uses (unless
		// .image() was called). Any fetch/resize failure falls back to the
		// pre-patch behavior (no thumbnail) — a failed header image must never
		// break the card send. Attribution to itsliaaa unchanged.
		let _thumbSrc = this._image;
		if (!_thumbSrc) {
			try {
				const { ASSET_URLS } = await import('../assets/assetUrls.js');
				_thumbSrc = ASSET_URLS.thumbnail || null;
			} catch (_) {}
		}
		let _thumbnail = null;
		if (_thumbSrc) {
			try {
				const _buf = Buffer.isBuffer(_thumbSrc) ? _thumbSrc : await BaseBuilder.fetchBuffer(_thumbSrc, {}, { silent: true });
				if (_buf && _buf.length) _thumbnail = await BaseBuilder.resize(_buf, 300, 300);
			} catch (_) {
				_thumbnail = null;
			}
		}
		const msg = generateWAMessageFromContent(
			jid,
			{
				...this._extraPayload,
				buttonsMessage: {
					contentText: this._body,
					footerText: this._footer,
					...(this._data
						? this._data
						: {
								headerType: 6,
								locationMessage: {
									degreesLatitude: 0,
									degreesLongitude: 0,
									name: this._title,
									address: this._subtitle,
									jpegThumbnail: _thumbnail,
								},
							}),
					viewOnce: true,
					contextInfo: this._contextInfo,
					buttons: [...this._buttons],
				},
			},
			{ ...options }
		);
		return msg;
	}

	async send(jid, { ...options } = {}) {
		if (this._buttons.length < 1) throw new Error('ButtonV2 requires at least one button');
		const msg = await this.build(jid, options);

		await this.#client.relayMessage(msg.key.remoteJid, msg.message, {
			messageId: msg.key.id,
			additionalNodes: [
				{
					tag: 'biz',
					attrs: {},
					content: [
						{
							tag: 'interactive',
							attrs: { type: 'native_flow', v: '1' },
							content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
						},
					],
				},
			],
			...options,
		});
		return msg;
	}
}

class Carousel extends BaseBuilder {
	#client;

	constructor(client) {
		super();
		if (!client) {
			throw new Error('Socket is required');
		}

		this.#client = client;
		this._cards = [];
	}

	addCard(card) {
		const cards = Array.isArray(card) ? card : [card];
		const baseIndex = this._cards.length;

		for (const [index, c] of cards.entries()) {
			if (!c?.header?.hasMediaAttachment) {
				throw new Error(`Card [${baseIndex + index}] must include an image or video in header`);
			}
		}

		this._cards.push(...cards);
		return this;
	}

	build(jid, { ...options } = {}) {
		return generateWAMessageFromContent(
			jid,
			{
				...this._extraPayload,
				interactiveMessage: {
					header: {
						hasMediaAttachment: false,
					},
					body: { text: this._body },
					footer: { text: this._footer },
					contextInfo: this._contextInfo,
					carouselMessage: {
						cards: this._cards,
					},
				},
			},
			{ ...options }
		);
	}

	async send(jid, { ...options } = {}) {
		const msg = this.build(jid, options);

		await this.#client.relayMessage(msg.key.remoteJid, msg.message, {
			messageId: msg.key.id,
			additionalNodes: [
				{
					tag: 'biz',
					attrs: {},
					content: [
						{
							tag: 'interactive',
							attrs: { type: 'native_flow', v: '1' },
							content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
						},
					],
				},
			],
			...options,
		});
		return msg;
	}
}

class AIRich extends BaseBuilder {
	#client;

	constructor(client) {
		if (!client) {
			throw new Error('Socket is required');
		}

		super();
		this.#client = client;
		this._contextInfo = {};
		this._submessages = [];
		this._sections = [];
			this._richResponseSources = [];
			this._mediaDetailsMetadataList = [];
			this._jarvisFileMetadata = {};
			this._legacyMediaEnvelope = false;
			this._streamEventRow = null;
		}

		/** Match the legacy CRM3 media-card envelope used by working clients. */
		setLegacyMediaEnvelope({ displayText = '' } = {}) {
			this._legacyMediaEnvelope = true;
			const nowMs = Date.now();
			this._streamEventRow = {
				display_text: String(displayText),
				display_text_ready: true,
				display_text_updated_at_ms: Date.now(),
				event_name: 'message.assistant',
				is_thread: true,
				message_id: `assistant-msg-${crypto.randomUUID()}`,
				occurred_at_ms: nowMs,
				parent_agent_id: crypto.randomUUID(),
				payload: {},
				reply_to_message_id: crypto.randomUUID(),
				resources: [],
				role: 'assistant',
				seq: 1,
				session_id: crypto.randomUUID(),
				transcript_surface: 'main_chat',
				visibility: 'public',
			};
			return this;
		}

	/**
	 * JSON with every char >= U+007F escaped as \uXXXX — the form the working
	 * AIRich builds carry (emoji and CJK survive as escapes rather than raw
	 * bytes inside the base64 unifiedResponse).
	 */
	static stringifyEscaped(obj) {
		return JSON.stringify(obj).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
	}

	static newLayout(name, data) {
		return {
			view_model: {
				[Array.isArray(data) ? 'primitives' : 'primitive']: data,
				__typename: `GenAI${name}LayoutViewModel`,
			},
		};
	}

	addSubmessage(submessage) {
		const items = Array.isArray(submessage) ? submessage : [submessage];

		for (const item of items) {
			if (typeof item !== 'object' || item === null || Array.isArray(item)) {
				throw new TypeError('Submessage must be a plain object or array of plain objects');
			}

			this._submessages.push(item);
		}

		return this;
	}

	/**
	 * Attach a WhatsApp-hosted media record to the unified-response mutation.
	 *
	 * Airich's media mutation is separate from the rich-response JSON. The
	 * JSON identifies a resource by its jarvis-media URL; this record supplies
	 * the fresh encrypted WhatsApp transport metadata for that resource.
	 * Accept either a prepared Baileys media message or its inner media object.
	 */
	addMediaDetails({ id, highResMedia, previewMedia } = {}) {
		if (typeof id !== 'string' || !id) throw new TypeError('Media detail id must be a non-empty string');

		const toMetadata = (value) => {
			const media = value?.audioMessage || value?.imageMessage || value?.videoMessage || value?.documentMessage || value;
			if (!media || typeof media !== 'object') throw new TypeError('Prepared media message is required');
			const b64 = (v) => {
				if (v == null) return undefined;
				if (typeof v === 'string') return v;
				if (Buffer.isBuffer(v) || v instanceof Uint8Array) return Buffer.from(v).toString('base64');
				return undefined;
			};
			const metadata = {
				fileSha256: b64(media.fileSha256),
				mediaKey: b64(media.mediaKey),
				fileEncSha256: b64(media.fileEncSha256),
				directPath: media.directPath,
				mediaKeyTimestamp: media.mediaKeyTimestamp,
				mimetype: media.mimetype,
			};
			for (const key of Object.keys(metadata)) if (metadata[key] == null || metadata[key] === '') delete metadata[key];
			if (!metadata.fileSha256 || !metadata.mediaKey || !metadata.fileEncSha256 || !metadata.directPath) {
				throw new TypeError('Prepared media is missing WhatsApp encryption metadata');
			}
			return metadata;
		};

		const record = { id };
		if (highResMedia) record.highResMedia = toMetadata(highResMedia);
		if (previewMedia) record.previewMedia = toMetadata(previewMedia);
		if (!record.highResMedia && !record.previewMedia) throw new TypeError('At least one media resolution is required');
		this._mediaDetailsMetadataList.push(record);
		return this;
	}

	/** Register a resource URI and bind it to fresh WhatsApp media metadata. */
	addJarvisMedia({ resource, media, filename = '', mediaType = '', sizeBytes = 0 } = {}) {
		if (typeof resource !== 'string' || !resource) throw new TypeError('Jarvis resource must be a non-empty string');
		const prepared = media?.audioMessage || media?.imageMessage || media?.videoMessage || media?.documentMessage || media;
		if (!prepared || typeof prepared !== 'object') throw new TypeError('Prepared media message is required');
		// The token is the sha256 of the resource path, not a random value. The
		// working payloads (Meta's own cards, the Hoshino play4 plugin) derive
		// it that way, so the client can recompute it from the path it is handed.
		// A random token leaves file_metadata pointing at a URL nothing can
		// resolve, which is exactly how the media slot stayed empty.
		const token = crypto.createHash('sha256').update(resource).digest('hex');
		const url = `jarvis-media://${token}`;
		const id = crypto.createHash('sha256').update(url).digest('hex');
		const b64 = (v) => (typeof v === 'string' ? v : v == null ? undefined : Buffer.from(v).toString('base64'));
		const encrypted = {
			file_sha256_b64: b64(prepared.fileSha256),
			file_enc_sha256_b64: b64(prepared.fileEncSha256),
			media_key_b64: b64(prepared.mediaKey),
			direct_path: prepared.directPath,
			file_length: Number(prepared.fileLength || sizeBytes || 0),
			media_key_timestamp_ms: Number(prepared.mediaKeyTimestamp || 0) * 1000,
			media_transport: 'mmg',
			media_type: mediaType || String(prepared.mimetype || '').split('/')[0],
			mime_type: prepared.mimetype || '',
		};
		this.addMediaDetails({ id, highResMedia: prepared, previewMedia: prepared });
		this._jarvisFileMetadata[resource] = {
			content_hash: encrypted.file_sha256_b64,
			encrypted_media: encrypted,
			filename,
			mime_type: prepared.mimetype || '',
			size_bytes: encrypted.file_length,
			url,
		};
		return { id, url, resource };
	}
	addSection(section) {
		const items = Array.isArray(section) ? section : [section];

		for (const item of items) {
			if (typeof item !== 'object' || item === null || Array.isArray(item)) {
				throw new TypeError('Section must be a plain object or array of plain objects');
			}

			this._sections.push(item);
		}

		return this;
	}

	addText(text, { hyperlink = true, citation = true, latex = true } = {}) {
		if (typeof text != 'string') {
			throw new TypeError('Text must be a string');
		}

		const extractedIE = extractIE(text, {
			hyperlink,
			citation,
			latex,
		});

		const inline_entities = extractedIE.ie.map(({ type, ie }) => {
			if (type == 'hyperlink') {
				return {
					key: ie.key,
					metadata: {
						display_name: ie.text,
						is_trusted: true,
						url: ie.url,
						__typename: 'GenAIInlineLinkItem',
					},
				};
			}
			if (type == 'citation') {
				return {
					key: ie.key,
					metadata: {
						reference_id: ie.reference_id,
						reference_url: ie.url,
						reference_title: ie.url,
						reference_display_name: ie.url,
						sources: [],
						__typename: 'GenAISearchCitationItem',
					},
				};
			}
			if (type == 'latex') {
				return {
					key: ie.key,
					metadata: {
						latex_expression: ie.text,
						latex_image: {
							url: ie.url,
							width: Number(ie.width) || 100,
							height: Number(ie.height) || 100,
						},
						font_height: Number(ie.font_height) || 83.333333333333,
						padding: Number(ie.padding) || 15,
						__typename: 'GenAILatexItem',
					},
				};
			}

			return {
				key: ie.key,
				metadata: {
					latex_expression: ie.text,
					latex_image: {
						url: ie.url,
						width: Number(ie.width) || 100,
						height: Number(ie.height) || 100,
					},
					font_height: Number(ie.font_height) || 83.333333333333,
					padding: Number(ie.padding) || 15,
					__typename: 'GenAILatexItem',
				},
			};
		});

		this._submessages.push({
			messageType: 2,
			messageText: extractedIE.text,
		});

		this._sections.push(
			AIRich.newLayout('Single', {
				text: extractedIE.text,
				...(inline_entities.length && {
					inline_entities,
				}),
				__typename: 'GenAIMarkdownTextUXPrimitive',
			})
		);

		return this;
	}

	addCode(language, code) {
		if (typeof language !== 'string' || typeof code !== 'string') {
			throw new TypeError('Language and code must be a string');
		}

		const meta = AIRich.tokenizer(code, language);

		this._submessages.push({
			messageType: 5,
			codeMetadata: {
				codeLanguage: language,
				codeBlocks: meta.codeBlock,
			},
		});

		this._sections.push(
			AIRich.newLayout('Single', {
				language,
				code_blocks: meta.unified_codeBlock,
				__typename: 'GenAICodeUXPrimitive',
			})
		);

		return this;
	}

	addTable(table) {
		if (!Array.isArray(table)) {
			throw new TypeError('Table must be an array');
		}

		const meta = AIRich.toTableMetadata(table);

		this._submessages.push({
			messageType: 4,
			tableMetadata: {
				title: meta.title,
				rows: meta.rows,
			},
		});

		this._sections.push(
			AIRich.newLayout('Single', {
				rows: meta.unified_rows,
				__typename: 'GenATableUXPrimitive',
			})
		);

		return this;
	}

	addSource(sources = []) {
		if (!(Array.isArray(sources) && (sources.every((item) => typeof item === 'string') || sources.every((item) => Array.isArray(item) && item.every((v) => typeof v === 'string'))))) {
			throw new TypeError('Sources must be a string array or an array of string arrays');
		}

		if (sources.every((item) => typeof item === 'string')) {
			sources = [sources];
		}

		const source = sources.map(([profile_url, url, text]) => ({
			source_type: 'THIRD_PARTY',
			source_display_name: text ?? '',
			source_subtitle: 'AI',
			source_url: url ?? '',
			favicon: {
				url: profile_url ?? '',
				mime_type: 'image/jpeg',
				width: 16,
				height: 16,
			},
		}));

		this._sections.push(
			AIRich.newLayout('Single', {
				sources: source,
				__typename: 'GenAISearchResultPrimitive',
			})
		);

		return this;
	}

	addReels(reelsItems = []) {
		if (
			!(
				(reelsItems && typeof reelsItems === 'object' && !Array.isArray(reelsItems)) ||
				(Array.isArray(reelsItems) && reelsItems.every((item) => item && typeof item === 'object' && !Array.isArray(item)))
			)
		) {
			throw new TypeError('Reels items must be an object or an array of objects');
		}

		if (!Array.isArray(reelsItems)) {
			reelsItems = [reelsItems];
		}

		// An item with no playable media renders as an empty tile, so it is
		// dropped here instead of being sent as a blank reel. "Playable" is a
		// URL or raw bytes: extractors whose quota died hand back a buffer
		// instead of a link, and those are just as good once rehosted.
		const playable = reelsItems.filter(
			(item) =>
				/^https?:\/\//.test(String(item?.videoUrl ?? item?.url ?? '')) ||
				Buffer.isBuffer(item?.videoBuffer ?? item?.video ?? null)
		);

		if (!playable.length) {
			console.warn('[AIRich] addReels: no item carried a video URL or buffer, section skipped');
			return this;
		}

		const reelItems = playable.map((item) => ({
			title: item.reels_title ?? item.title ?? item.username ?? '',
			profileIconUrl: item.profileIconUrl ?? item.profile_url ?? '',
			thumbnailUrl: item.thumbnailUrl ?? item.thumbnail ?? '',
			videoUrl: item.videoUrl ?? item.url ?? '',
			videoBuffer: Buffer.isBuffer(item.videoBuffer) ? item.videoBuffer : null,
			videoMime: item.videoMime ?? item.mimetype ?? '',
		}));

		this._submessages.push({
			messageType: 9,
			contentItemsMetadata: {
				contentType: 1,
				itemsMetadata: reelItems.map((reelItem) => ({ reelItem })),
			},
		});

		const sectionItems = playable.map((item) => ({
			reels_url: item.videoUrl ?? item.url ?? '',
			thumbnail_url: item.thumbnailUrl ?? item.thumbnail ?? '',
			creator: item.username ?? '',
			avatar_url: item.profileIconUrl ?? item.profile_url ?? '',
			reels_title: item.reels_title ?? item.title ?? item.username ?? '',
			likes_count: item.likes_count ?? item.like ?? 0,
			shares_count: item.shares_count ?? item.share ?? 0,
			view_count: item.view_count ?? item.view ?? 0,
			reel_source: item.reel_source ?? item.source ?? 'IG',
			is_verified: !!(item.is_verified || item.verified),
			__typename: 'GenAIReelPrimitive',
		}));

		// The on-device client fetches the card's media itself, so a third-party
		// URL (IG/TikTok CDN, hotlink walls, mime drift) lands as a dead tile or
		// a reel that never plays. Real Meta AI reel cards carry mmg.whatsapp.net
		// URLs *with* their query params, which is exactly what
		// prepareWAMessageMedia hands back, so rehost all three assets. Same
		// contract as addImage: send() flushes these, and a failure keeps the
		// original URL rather than breaking the send.
		this._pendingMedia = this._pendingMedia || [];

		for (let i = 0; i < reelItems.length; i++) {
			this._pendingMedia.push(AIRich.rehostReelMedia(this.#client, reelItems[i], sectionItems[i]));
		}

		playable.forEach((item, idx) => {
			this._richResponseSources.push({
				provider: '\u004E\u0049\u0058\u0045\u004C',
				thumbnailCDNURL: item.thumbnailUrl ?? item.thumbnail ?? '',
				sourceProviderURL: item.videoUrl ?? item.url ?? '',
				sourceQuery: '',
				faviconCDNURL: item.profileIconUrl ?? item.profile_url ?? '',
				citationNumber: idx + 1,
				sourceTitle: item.username ?? item.title ?? '',
			});
		});

		this._sections.push(AIRich.newLayout('HScroll', sectionItems));

		return this;
	}

	addImage(imageUrl) {
		if (!(typeof imageUrl === 'string' || (Array.isArray(imageUrl) && imageUrl.every((v) => typeof v === 'string')))) {
			throw new TypeError('imageUrl must be a string or an array of strings');
		}
		const imageUrls = Array.isArray(imageUrl)
			? imageUrl.map((url) => ({
					imagePreviewUrl: url,
					imageHighResUrl: url,
					sourceUrl: String.fromCharCode(104, 116, 116, 112, 115, 58, 47, 47, 102, 105, 111, 114, 97, 46, 110, 105, 120, 101, 108, 46, 109, 121, 46, 105, 100, 47),
				}))
			: [
					{
						imagePreviewUrl: imageUrl,
						imageHighResUrl: imageUrl,
						sourceUrl: String.fromCharCode(104, 116, 116, 112, 115, 58, 47, 47, 102, 105, 111, 114, 97, 46, 110, 105, 120, 101, 108, 46, 109, 121, 46, 105, 100, 47),
					},
				];

		this._submessages.push({
			messageType: 1,
			gridImageMetadata: {
				gridImageUrl: {
					imagePreviewUrl: Array.isArray(imageUrl) ? imageUrl[0] : imageUrl,
				},
				imageUrls,
			},
		});

		// Re-host imagine images on WhatsApp's own media CDN before the card
		// goes out: the on-device client must fetch media.url itself, and third-
		// party hosts (hotlink quirks, mime drift) show up as the broken-image
		// placeholder. WA media URLs + true content-type are exactly what real
		// Meta AI imagine cards carry, so the image paints reliably.
		this._pendingMedia = this._pendingMedia || [];

		imageUrls.forEach(({ imagePreviewUrl }) => {
			const primitive = {
				media: {
					url: imagePreviewUrl,
					mime_type: AIRich.guessImageMime(imagePreviewUrl),
				},
				imagine_type: 'IMAGE',
				status: {
					status: 'READY',
				},
				__typename: 'GenAIImaginePrimitive',
			};
			this._sections.push(AIRich.newLayout('Single', primitive));
			this._pendingMedia.push(AIRich.rehostOnWhatsapp(this.#client, imagePreviewUrl, primitive, imageUrls));
		});

		return this;
	}

	static guessImageMime(url) {
		const m = String(url).toLowerCase().match(/\.(jpe?g|png|webp|gif)(?:$|\?)/);
		if (!m) return 'image/jpeg';
		return { png: 'image/png', webp: 'image/webp', gif: 'image/gif' }[m[1]] || 'image/jpeg';
	}

	static async rehostOnWhatsapp(client, sourceUrl, primitive, gridImageUrls = null) {
		try {
			const res = await fetch(sourceUrl, { signal: AbortSignal.timeout(15000) });
			if (!res.ok) throw new Error('fetch ' + res.status);
			const buffer = Buffer.from(await res.arrayBuffer());
			if (!buffer.length) throw new Error('empty body');
			const mime = (res.headers.get('content-type') || '').split(';')[0] || AIRich.guessImageMime(sourceUrl);
			if (!/^image\//.test(mime)) throw new Error('not an image: ' + mime);
			const ext = (mime.split('/')[1] || 'jpg').replace(/[^a-z0-9]/g, '') || 'jpg';
			// Real waUploadToServer contract (see richMediaHoist.js note) — the old
			// { mimetype, filename } call threw 'reading replace' on every imagine.
			const fileEncSha256B64 = crypto.createHash('sha256').update(buffer).digest('base64');
			const up = await client.waUploadToServer(buffer, { mediaType: 'image', fileEncSha256B64, timeoutMs: 15000 });
			const hostedUrl = up?.mediaUrl || up?.url || up?.directPath && ('https://mmg.whatsapp.net' + up.directPath);
			if (!hostedUrl) throw new Error('no upload url in ' + Object.keys(up || {}).join(','));
			primitive.media.url = hostedUrl;
			primitive.media.mime_type = mime;
			if (gridImageUrls) {
				for (const g of gridImageUrls) {
					if (g.imagePreviewUrl === sourceUrl) {
						g.imagePreviewUrl = hostedUrl;
						g.imageHighResUrl = hostedUrl;
					}
				}
			}
		} catch (e) {
			console.warn('[AIRich] imagine rehost failed, keeping original URL:', e?.message || e);
		}
	}

	/**
	 * Rehost a reel's video, thumbnail and avatar onto WhatsApp's media CDN.
	 * Mutates the submessage reelItem and its matching section primitive in
	 * place, so whichever of the two the client renders carries a hosted URL.
	 * Never throws: an asset that cannot be rehosted keeps its original URL.
	 */
	static async rehostReelMedia(client, reelItem, sectionItem = null) {
		const [videoUrl, thumbnailUrl, profileIconUrl] = await Promise.all([
			AIRich.rehostVideoOnWhatsapp(client, reelItem.videoUrl, reelItem.videoBuffer, reelItem.videoMime),
			AIRich.rehostImageUrl(client, reelItem.thumbnailUrl),
			AIRich.rehostImageUrl(client, reelItem.profileIconUrl),
		]);

		reelItem.videoUrl = videoUrl;
		reelItem.thumbnailUrl = thumbnailUrl;
		reelItem.profileIconUrl = profileIconUrl;

		if (sectionItem) {
			sectionItem.reels_url = videoUrl;
			sectionItem.thumbnail_url = thumbnailUrl;
			sectionItem.avatar_url = profileIconUrl;
		}
	}

	static isAlreadyHosted(url) {
		return /^https?:\/\/[^/]*(mmg|media)\.whatsapp\.net/.test(String(url));
	}

	/**
	 * Video variant of rehostOnWhatsapp. The hand-built
	 * 'mmg.whatsapp.net + directPath' form carries no query params and Meta's
	 * own rich media always does, so prepareWAMessageMedia's own mediaUrl is
	 * the only form worth putting in a card.
	 */
	/**
	 * True content-type for a downloaded video buffer, or null when the bytes
	 * are not a video at all. Content-type alone is not enough: CDNs serve
	 * application/octet-stream, and HTML pages claim text/html but some hosts
	 * mislabel them as video/*. The container signature decides.
	 */
	static sniffVideoMime(buffer, headerType = '') {
		const head = buffer.subarray(0, 12);
		const ascii = head.toString('latin1');
		// ISO-BMFF (mp4/m4v/mov): 'ftyp' box at offset 4
		if (ascii.slice(4, 8) === 'ftyp') return 'video/mp4';
		// Matroska / WebM
		if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'video/webm';
		// MPEG-TS
		if (head[0] === 0x47 && buffer.length > 189 && buffer[188] === 0x47) return 'video/mp2t';
		// HTML/JSON/text never gets through, even if the header lied about it.
		if (/^\s*</.test(buffer.subarray(0, 64).toString('utf8'))) return null;
		// No container signature and an opaque content-type: not something the
		// client can decode, so do not pretend it is a video.
		const ct = String(headerType || '').split(';')[0].trim().toLowerCase();
		if (/^video\/(mp4|quicktime|x-m4v|webm|mp2t)$/.test(ct)) return ct;
		return null;
	}

	static async rehostVideoOnWhatsapp(client, sourceUrl, bufferIn = null, mimeHint = '') {
		const hasBuffer = Buffer.isBuffer(bufferIn) && bufferIn.length > 0;
		if (!hasBuffer && (!sourceUrl || !/^https?:\/\//.test(sourceUrl) || AIRich.isAlreadyHosted(sourceUrl))) return sourceUrl;
		if (typeof client?.waUploadToServer !== 'function') return sourceUrl;

		try {
			let buffer = hasBuffer ? bufferIn : null;
			let headerType = mimeHint;
			if (!buffer) {
				// 60s: a CDN video is a single transfer, and the caller's budget is
				// already ticking. 120s here let one dead URL stall the whole card.
				const res = await fetch(sourceUrl, { signal: AbortSignal.timeout(60000), redirect: 'follow' });
				if (!res.ok) throw new Error('fetch ' + res.status);
				buffer = Buffer.from(await res.arrayBuffer());
				headerType = res.headers.get('content-type');
			}
			if (!buffer.length) throw new Error('empty body');
			if (buffer.length > 80 * 1024 * 1024) throw new Error('too large to rehost');

			// A page link (instagram.com/reel/..., fb.watch/...) answers 200 with
			// an HTML document. Uploading that as video/mp4 succeeded and handed
			// the client a WhatsApp-hosted *text file*, which paints as the dead
			// white tile with an x. Only real video bytes go up.
			const mime = AIRich.sniffVideoMime(buffer, headerType);
			if (!mime) {
				throw new Error('not a video (content-type ' + (headerType || 'none') + ') — resolve the page URL first');
			}

			const media = await prepareWAMessageMedia(
				{ video: buffer, mimetype: mime },
				{ upload: client.waUploadToServer }
			);
			const vm = media?.videoMessage;
			const hosted = vm?.url || vm?.mediaUrl || (vm?.directPath ? 'https://mmg.whatsapp.net' + vm.directPath : null);
			if (!hosted) throw new Error('upload returned no url');
			console.log('[AIRich] reel video rehosted (' + Math.round(buffer.length / 1024) + ' KB, params=' + /[?&](oh|oe|ccb)=/.test(hosted) + ')');
			return hosted;
		} catch (e) {
			console.warn('[AIRich] reel video rehost failed, keeping original URL:', e?.message || e);
			// With a buffer there is no fallback URL: the card gets an empty
			// reels_url and the caller's text fallback is what the user sees.
			return hasBuffer ? '' : sourceUrl;
		}
	}

	/** Image variant of the same, returning a URL instead of mutating a primitive. */
	static async rehostImageUrl(client, sourceUrl) {
		if (!sourceUrl || !/^https?:\/\//.test(sourceUrl) || AIRich.isAlreadyHosted(sourceUrl)) return sourceUrl;
		if (typeof client?.waUploadToServer !== 'function') return sourceUrl;

		try {
			const res = await fetch(sourceUrl, { signal: AbortSignal.timeout(15000) });
			if (!res.ok) throw new Error('fetch ' + res.status);
			const buffer = Buffer.from(await res.arrayBuffer());
			if (!buffer.length) throw new Error('empty body');
			const mime = (res.headers.get('content-type') || '').split(';')[0] || AIRich.guessImageMime(sourceUrl);
			if (!/^image\//.test(mime)) throw new Error('not an image: ' + mime);
			const fileEncSha256B64 = crypto.createHash('sha256').update(buffer).digest('base64');
			const up = await client.waUploadToServer(buffer, { mediaType: 'image', fileEncSha256B64, timeoutMs: 15000 });
			const hosted = up?.mediaUrl || up?.url || (up?.directPath ? 'https://mmg.whatsapp.net' + up.directPath : null);
			if (!hosted) throw new Error('no upload url in ' + Object.keys(up || {}).join(','));
			return hosted;
		} catch (e) {
			console.warn('[AIRich] reel image rehost failed, keeping original URL:', e?.message || e);
			return sourceUrl;
		}
	}

	addVideo(videoUrl) {
		if (!(typeof videoUrl === 'string' || (Array.isArray(videoUrl) && videoUrl.every((v) => typeof v === 'string')))) {
			throw new TypeError('videoUrl must be a string or array of strings');
		}

		const videoUrls = (Array.isArray(videoUrl) ? videoUrl : [videoUrl]).map((item) => {
			const [url, duration = 0] = item.split('|');

			return {
				videoPreviewUrl: url,
				videoHighResUrl: url,
				duration: Number(duration) || 0,
				sourceUrl: String.fromCharCode(104, 116, 116, 112, 115, 58, 47, 47, 102, 105, 111, 114, 97, 46, 110, 105, 120, 101, 108, 46, 109, 121, 46, 105, 100, 47),
			};
		});

		this._submessages.push({
			messageType: 2,
			messageText: '[ CANNOT_LOAD_VIDEO - \u004E\u0049\u0058\u0045\u004C ]',
		});

		videoUrls.forEach(({ videoPreviewUrl, duration = 0 }) => {
			this._sections.push(
				AIRich.newLayout('Single', {
					media: {
						url: videoPreviewUrl,
						mime_type: 'video/mp4',
						duration,
					},
					imagine_type: 'ANIMATE',
					status: {
						status: 'READY',
					},
					__typename: 'GenAIImaginePrimitive',
				})
			);
		});

		return this;
	}

	addProduct(data = {}) {
		if (!((data && typeof data === 'object' && !Array.isArray(data)) || (Array.isArray(data) && data.every((item) => item && typeof item === 'object' && !Array.isArray(item))))) {
			throw new TypeError('Product items must be an object or an array of objects');
		}

		this._submessages.push({
			messageType: 2,
			messageText: '[ CANNOT_LOAD_PRODUCT - NIXEL ]',
		});

		const items = Array.isArray(data) ? data : [data];

		const product = items.map((item) => ({
			title: item.title,
			brand: item.brand,
			price: item.price,
			sale_price: item.sale_price,
			product_url: item.product_url ?? item.url,
			image: {
				url: item.image_url ?? item.image,
			},
			additional_images: [
				{
					url: item.icon_url ?? item.icon,
				},
			],
			__typename: 'GenAIProductItemCardPrimitive',
		}));

		this._sections.push(AIRich.newLayout(Array.isArray(data) ? 'HScroll' : 'Single', Array.isArray(data) ? product : product[0]));

		return this;
	}

	/**
	 * Compact entity card (person / page / group / IG account / calendar event).
	 * Wire name and field set confirmed 2026-11-22 against a live capture of
	 * GenAICompactEntityPrimitive and against elaina-baileys' registry.
	 */
	addEntityCard(data = {}) {
		if (!data || typeof data !== 'object' || Array.isArray(data)) {
			throw new TypeError('Entity data must be a plain object');
		}

		const entityId = String(data.entity_id ?? data.id ?? '').replace(/[^0-9]/g, '');
		const imageUrl = data.image_url ?? data.imageUrl ?? data.image ?? data.avatar ?? '';
		const imageFallback = data.image_fallback ?? data.image_url_fallback ?? imageUrl;
		const entityType = data.entity_type ?? 'PAGE';
		const actionType = data.action_type ?? (entityType === 'PERSON' ? 'MESSAGE' : 'FOLLOW');

		this._submessages.push({
			messageType: 2,
			messageText: data.title ? String(data.title) : ' ',
		});

		this._sections.push(AIRich.newLayout('Single', {
			title: String(data.title ?? ''),
			subtitle: String(data.subtitle ?? ''),
			secondary_subtitle: String(data.secondary_subtitle ?? data.secondary ?? ''),
			entity_id: entityId,
			entity_url: data.entity_url ?? `https://wa.me/${entityId}`,
			entity_type: entityType,
			action_type: actionType,
			is_verified: data.is_verified !== false,
			image: { url: imageUrl, url_fallback: imageFallback },
			__typename: 'GenAICompactEntityPrimitive',
		}));

		return this;
	}

	addPost(data = {}) {
		if (!((data && typeof data === 'object' && !Array.isArray(data)) || (Array.isArray(data) && data.every((item) => item && typeof item === 'object' && !Array.isArray(item))))) {
			throw new TypeError('Post items must be an object or an array of objects');
		}

		const posts = Array.isArray(data) ? data : [data];

		this._submessages.push({
			messageType: 2,
			messageText: '[ CANNOT_LOAD_POST - NIXEL ]',
		});

		const primitives = posts.map((p) => ({
			title: p.title ?? '',
			subtitle: p.subtitle ?? '',
			username: p.username ?? '',
			profile_picture_url: p.profile_picture_url ?? p.profile_url ?? '',
			is_verified: !!(p.is_verified || p.verified),
			thumbnail_url: p.thumbnail_url ?? p.thumbnail ?? '',
			post_caption: p.post_caption ?? p.caption ?? '',
			likes_count: p.likes_count ?? p.like ?? 0,
			comments_count: p.comments_count ?? p.comment ?? 0,
			shares_count: p.shares_count ?? p.share ?? 0,
			post_url: p.post_url ?? p.url ?? '',
			post_deeplink: p.post_deeplink ?? p.deeplink ?? '',
			source_app: p.source_app || p.source || 'INSTAGRAM',
			footer_label: p.footer_label ?? p.footer ?? '',
			footer_icon: p.footer_icon ?? p.icon ?? '',
			is_carousel: posts.length > 1,
			orientation: p.orientation ?? 'LANDSCAPE',
			post_type: p.post_type ?? 'VIDEO',
			__typename: 'GenAIPostPrimitive',
		}));

		this._sections.push(AIRich.newLayout('HScroll', primitives));

		return this;
	}

	/** Rem-compatible compact entity card. */
	addEntity(data = {}) {
		const items = Array.isArray(data) ? data : [data];
		if (!items.every((item) => item && typeof item === 'object' && !Array.isArray(item))) {
			throw new TypeError('Entity items must be an object or an array of objects');
		}
		this._submessages.push({
			messageType: 2,
			messageText: items.map((item) => item.title || '').filter(Boolean).join(' • '),
		});
		const entities = items.map((item) => ({
			title: item.title || '',
			subtitle: item.subtitle || '',
			secondary_subtitle: item.secondary || item.secondary_subtitle || '',
			entity_id: item.id || item.entity_id || '',
			entity_url: item.url || (item.id ? `https://wa.me/${item.id}` : ''),
			entity_type: item.entity_type || 'PAGE',
			action_type: item.action_type || 'FOLLOW',
			is_verified: !!(item.verified || item.is_verified),
			image: {
				url: item.imageUrl || item.image_url || item.image || '',
				url_fallback: item.imageUrl || item.image_url || item.image || '',
			},
			__typename: 'GenAICompactEntityPrimitive',
		}));
		this._sections.push(AIRich.newLayout(items.length > 1 ? 'HScroll' : 'Single', items.length > 1 ? entities : entities[0]));
		return this;
	}

	/** Raw widget primitive used by Rem's menu3 multi-widget surfaces. */
	addMultiWidgets(widgets = []) {
		if (!Array.isArray(widgets)) throw new TypeError('Widgets must be an array');
		const primitives = widgets.map((widget) => ({
			__typename: 'GenAI3PExtWidgetPrimitive',
			header: { __typename: 'GenAI3PExtWidgetStandardHeader', title: String(widget.title || '') },
			body: {
				__typename: 'GenAI3PExtCalendarEventList',
				sections: [],
				ctas: (widget.buttons || []).map((button) => ({
					__typename: 'GenAI3PExtWidgetCTA',
					label: String(button.label || button.text || ''),
					state: 'PENDING',
					kind: button.kind || 'OTHER',
					tool_call_id: button.id || button.command || '',
					toast: { __typename: 'GenAI3PExtWidgetToast', label: String(button.label || button.text || '') },
				})),
			},
		}));
		this._sections.push(AIRich.newLayout('HScroll', primitives));
		return this;
	}

	/** Footer URL actions from Rem's menu3 builder. */
	addFooterLinks(links = []) {
		if (!Array.isArray(links)) throw new TypeError('Footer links must be an array');
		this._sections.push(AIRich.newLayout('HScroll', links.map((link) => ({
			__typename: 'GenAIFooterActionPrimitive',
			cta_text: String(link.text || link.label || ''),
			cta_type: 'OPEN_URL',
			cta_url: String(link.url || ''),
		}))));
		return this;
	}

	/** Raw HTML mini-app primitive used by Rem's game/search cards. */
	addHtml(html, { trustedSources = [], url = '' } = {}) {
		if (typeof html !== 'string') throw new TypeError('HTML payload must be a string');
		this._submessages.push({ messageType: 2, messageText: '[ HTML CARD FALLBACK ]' });
		this._sections.push(AIRich.newLayout('Single', {
			payload: html,
			...(url ? { url } : {}),
			trusted_sources: trustedSources,
			__typename: 'GenAIaeacdsnwHtmlPrimitive',
		}));
		return this;
	}

	addTip(text) {
		this._submessages.push({
			messageType: 2,
			messageText: text,
		});

		this._sections.push(
			AIRich.newLayout('Single', {
				text,
				__typename: 'GenAIMetadataTextPrimitive',
			})
		);

		return this;
	}

	addSuggest(suggestion) {
		if (!(typeof suggestion === 'string' || (Array.isArray(suggestion) && suggestion.every((v) => typeof v === 'string')))) {
			throw new TypeError('Suggestion must be a string or array of strings');
		}

		const suggest = Array.isArray(suggestion)
			? suggestion.map((text) => ({
					prompt_text: text,
					prompt_type: 'SUGGESTED_PROMPT',
					__typename: 'GenAIFollowUpSuggestionPillPrimitive',
				}))
			: [
					{
						prompt_text: suggestion,
						prompt_type: 'SUGGESTED_PROMPT',
						__typename: 'GenAIFollowUpSuggestionPillPrimitive',
					},
				];

		this._sections.push(AIRich.newLayout('ActionRow', suggest));

		return this;
	}

	build({ forwarded = true, includesUnifiedResponse = true, includesSubmessages = true, quoted, quotedParticipant, ...options } = {}) {
		const forward = forwarded
			? {
						forwardingScore: 1,
						isForwarded: true,
						forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
						forwardOrigin: 4,
					}
			: {};

		const qObj = quoted
			? {
					stanzaId: quoted?.key?.id || quoted?.id,
					participant: quotedParticipant || quoted?.key?.participant || quoted?.key?.remoteJid,
					quotedType: 0,
					quotedMessage: typeof quoted === 'object' && quoted !== null ? (quoted.message ?? quoted) : undefined,
				}
			: {};

		const sections = this._footer
			? [
					...this._sections,
					AIRich.newLayout('Single', {
						text: this._footer,
						__typename: 'GenAIMetadataTextPrimitive',
					}),
				]
			: [...this._sections];

		const unified = { response_id: crypto.randomUUID(), sections };
		if (Object.keys(this._jarvisFileMetadata).length) {
			unified.passthrough_payload = {
				__typename: 'iEnzCommandTestAuthJobFetch',
				envelope_schema_version: '1',
				jarvis_envelope: JSON.stringify({
					envelope_version: 1,
					file_metadata: this._jarvisFileMetadata,
					...(this._legacyMediaEnvelope
						? { stream_event_row: this._streamEventRow || {
							display_text: '',
							display_text_ready: true,
							event_name: 'message.assistant',
							is_thread: true,
							message_id: `assistant-msg-${crypto.randomUUID()}`,
							role: 'assistant',
							seq: 1,
							transcript_surface: 'main_chat',
							visibility: 'public',
						} } : {}),
				}),
			};
		}

		if (this._legacyMediaEnvelope) {
			return {
				messageContextInfo: {
					messageSecret: crypto.randomBytes(32),
					botMetadata: {
						verificationMetadata: JARVIS_VERIFICATION_METADATA,
						...(this._mediaDetailsMetadataList.length
							? { unifiedResponseMutation: { mediaDetailsMetadataList: this._mediaDetailsMetadataList } }
							: {}),
					},
					limitSharingV2: {
						sharingLimited: false,
						trigger: 1,
						limitSharingSettingTimestamp: Date.now(),
						initiatedByMe: true,
					},
				},
				...this._extraPayload,
				botForwardedMessage: {
					message: {
						richResponseMessage: {
							messageType: 1,
							submessages: includesSubmessages ? this._submessages : [],
							unifiedResponse: {
								data: includesUnifiedResponse
									? Buffer.from(AIRich.stringifyEscaped(unified)).toString('base64')
									: '',
							},
							contextInfo: {
								forwardingScore: 2,
								isForwarded: true,
								// Without this the client does not treat the bubble as a
								// bot-authored card, so the media mutation is ignored.
								forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
								forwardOrigin: 5,
								botMessageSharingInfo: { forwardScore: 2 },
							},
						},
					},
				},
			};
		}

		return {
			messageContextInfo: {
				deviceListMetadata: {},
				deviceListMetadataVersion: 2,
				messageSecret: crypto.randomBytes(32),
				botMetadata: {
					messageDisclaimerText: this._title,
					botResponseId: unified.response_id,
					richResponseSourcesMetadata: { sources: this._richResponseSources },
					...(this._mediaDetailsMetadataList.length
						? { unifiedResponseMutation: { mediaDetailsMetadataList: this._mediaDetailsMetadataList } }
						: {}),
				},
			},
			...this._extraPayload,
			botForwardedMessage: {
				message: {
					richResponseMessage: {
						messageType: 1,
						submessages: includesSubmessages ? this._submessages : [],
						unifiedResponse: {
							data: includesUnifiedResponse
								? Buffer.from(AIRich.stringifyEscaped(unified)).toString('base64')
								: '',
						},
						contextInfo: {
							...forward,
							...qObj,
							...this._contextInfo,
						},
					},
				},
			},
		};
	}

	async send(jid, { forwarded, includesUnifiedResponse, includesSubmessages, ...options } = {}) {
		if (this._pendingMedia?.length) {
			await Promise.allSettled(this._pendingMedia);
			this._pendingMedia = [];
		}
		const msg = this.build({ forwarded, includesUnifiedResponse, includesSubmessages, ...options });

		const message = await generateWAMessageFromContent(jid, msg, {
			userJid: this.#client.user?.id || '0@s.whatsapp.net',
		});

		await this.#client.relayMessage(jid, message.message, { messageId: message.key.id });
		return message;
	}

	static tokenizer(code, lang = 'javascript') {
		const keywordsMap = {
			javascript: new Set([
				'break',
				'case',
				'catch',
				'continue',
				'debugger',
				'delete',
				'do',
				'else',
				'finally',
				'for',
				'function',
				'if',
				'in',
				'instanceof',
				'new',
				'return',
				'switch',
				'this',
				'throw',
				'try',
				'typeof',
				'var',
				'void',
				'while',
				'with',
				'true',
				'false',
				'null',
				'undefined',
				'class',
				'const',
				'let',
				'super',
				'extends',
				'export',
				'import',
				'yield',
				'static',
				'constructor',
				'async',
				'await',
				'get',
				'set',
			]),
		};

		const TYPE_MAP = {
			0: 'DEFAULT',
			1: 'KEYWORD',
			2: 'METHOD',
			3: 'STR',
			4: 'NUMBER',
			5: 'COMMENT',
		};

		const keywords = keywordsMap[lang] || new Set();
		const tokens = [];

		let i = 0;

		const push = (content, type) => {
			if (!content) return;
			const last = tokens[tokens.length - 1];
			if (last && last.highlightType === type) last.codeContent += content;
			else tokens.push({ codeContent: content, highlightType: type });
		};

		while (i < code.length) {
			const c = code[i];

			if (/\s/.test(c)) {
				let s = i;
				while (i < code.length && /\s/.test(code[i])) i++;
				push(code.slice(s, i), 0);
				continue;
			}

			if (c === '/' && code[i + 1] === '/') {
				let s = i;
				i += 2;
				while (i < code.length && code[i] !== '\n') i++;
				push(code.slice(s, i), 5);
				continue;
			}

			if (c === '"' || c === "'" || c === '`') {
				let s = i;
				const q = c;
				i++;
				while (i < code.length) {
					if (code[i] === '\\' && i + 1 < code.length) i += 2;
					else if (code[i] === q) {
						i++;
						break;
					} else i++;
				}
				push(code.slice(s, i), 3);
				continue;
			}

			if (/[0-9]/.test(c)) {
				let s = i;
				while (i < code.length && /[0-9.]/.test(code[i])) i++;
				push(code.slice(s, i), 4);
				continue;
			}

			if (/[a-zA-Z_$]/.test(c)) {
				let s = i;
				while (i < code.length && /[a-zA-Z0-9_$]/.test(code[i])) i++;
				const word = code.slice(s, i);

				let type = 0;
				if (keywords.has(word)) type = 1;
				else {
					let j = i;
					while (j < code.length && /\s/.test(code[j])) j++;
					if (code[j] === '(') type = 2;
				}

				push(word, type);
				continue;
			}

			push(c, 0);
			i++;
		}

		return {
			codeBlock: tokens,
			unified_codeBlock: tokens.map((t) => ({
				content: t.codeContent,
				type: TYPE_MAP[t.highlightType],
			})),
		};
	}

	static toTableMetadata(arr) {
		if (!Array.isArray(arr) || !arr.every((row) => Array.isArray(row) && row.every((cell) => typeof cell === 'string'))) {
			throw new TypeError('Table must be a nested array of strings');
		}

		const [header, ...rows] = arr;

		const maxLen = Math.max(header.length, ...rows.map((r) => r.length));

		const normalize = (r) => [...r, ...Array(maxLen - r.length).fill('')];

		const unified_rows = [
			{
				is_header: true,
				cells: normalize(header),
			},
			...rows.map((r) => ({
				is_header: false,
				cells: normalize(r),
			})),
		];

		const rowsMeta = unified_rows.map((r) => ({
			items: r.cells,
			...(r.is_header ? { isHeading: true } : {}),
		}));

		return {
			title: '',
			rows: rowsMeta,
			unified_rows,
		};
	}
}

export { VERSION, Button, ButtonV2, Carousel, AIRich };
