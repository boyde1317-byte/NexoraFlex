import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { Button } from '../../lib/moonsonKit.js';
import { actionCard } from '../../lib/interactiveKit.js';
import { fileOrder, listOrders, peekOrder, takeOrder, ORDER_TTL_LABEL } from '../../lib/orderStore.js';
import brand from '../../../config/brand.js';
import owner from '../../../config/owner.js';
import { config } from '../../../config/index.js';
import { client } from '../../core/client.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Order a server plan; the owner approves or denies it.',
  unknown: 'unknown',
  noteLine: 'Note: _{note}_\n',
  newOrder: '🛒 *NEW SERVER ORDER* — {id}\n\nPlan: *{plan}* ({price} GHS)\nBuyer: {buyer}\n{note}\nApprove sends the buyer a confirmation with your payment link. Orders expire after {ttl}.',
  approvalFooter: '{botName} • Order approval',
  approveButton: '✅ Approve',
  denyButton: '❌ Deny',
  approvalFallback: '{body}\n\nApprove: {prefix}orderapprove {id}\nDeny: {prefix}orderdeny {id}',
  approved: '✅ *Your order was APPROVED!*\n\nPlan: *{plan}* — {price} GHS\n{note}{next}Quote order *{id}* so it\'s easy to match.',
  yourNote: 'Your note: _{note}_\n',
  settleWithLink: 'Next step — settle payment with the owner:\n{link}\n',
  settleReachOut: 'The owner will reach out to settle payment.\n',
  declined: '❌ Your order (*{plan}*, {id}) was declined. No hard feelings — you can check current plans with `{prefix}store`.',
  superOwnerOnly: '*Super owner only.*',
  noPending: 'No pending orders.',
  queueTitle: 'ORDER QUEUE',
  pending: '🛒 *PENDING ORDERS*\n\n{rows}',
  pendingRow: '`{prefix}orderapprove {id}` ← *{plan}* ({price} GHS) by {buyer}{note}',
  noteSuffix: ' — _{note}_',
  noMatching: 'No pending order matching *{id}*.',
  pickOne: 'Several orders pending — pick one: {ids}',
  approvedOwner: '✅ *Order {id} approved* ({plan} — {price} GHS).\nThe buyer got a confirmation with your payment link.',
  declinedOwner: '❌ *Order {id} declined* ({plan}).\nThe buyer has been informed.',
  planRow: '`{prefix}order {token}` — {ram} @ {price} GHS',
  intro: '🖥️ *ORDER A SERVER*\n\n`{prefix}order <plan> [note]`\n\n{plans}\n\nYour order goes to the owner for approval — you\'ll get a DM once it\'s reviewed. Orders expire after {ttl}.',
  orderTitle: 'ORDER',
  unknownPlan: 'Unknown plan *{plan}*. Check `{prefix}store` for current plans — e.g. `{prefix}order 4gb`.',
  queuedUnreached: 'Order *{id}* (*{plan}* — {price} GHS) is queued, but I couldn\'t reach the owner right now. They\'ll see it via `{prefix}order list`.',
  cardTitle: '🧾 Order {id}',
  cardSubtitle: '{ram} Server · {price} GHS',
  filed: '✅ *ORDER FILED*\n\nPlan: *{ram} RAM Server*\nPrice: *{price} GHS*\n{note}\nThe owner reviews it in their DM — you\'ll hear back here shortly. Quote *{id}* if you follow up. Orders expire after {ttl}.',
  copyright: '© {botName}',
  viewPlansButton: '🖥️ View Plans',
  mainMenuButton: '📋 {label}',
  filedPlain: '✅ *Order {id} filed* — *{ram}* at {price} GHS. The owner reviews it in their DM; you\'ll hear back soon.',
};

function loadPlans() {
  try {
    const raw = process.env.STORE_PLANS;
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return null;
}

const DEFAULT_PLANS = [
  { ram: '1GB',  price: 10 },  { ram: '2GB',  price: 20 },
  { ram: '3GB',  price: 30 },  { ram: '4GB',  price: 40 },
  { ram: '5GB',  price: 50 },  { ram: '6GB',  price: 60 },
  { ram: '8GB',  price: 80 },  { ram: '10GB', price: 100 },
];

function allPlans() {
  return loadPlans() || DEFAULT_PLANS;
}

function matchPlan(token) {
  const t = String(token || '').toLowerCase().replace(/[^0-9a-z]/g, '');
  if (!t) return null;
  for (const plan of allPlans()) {
    const ram = String(plan.ram).toLowerCase().replace(/[^0-9a-z]/g, '');
    if (ram === t || ram === `${t}gb` || t === ram.replace('gb', '')) return plan;
  }
  return null;
}

function superOwnerJid() {
  const num = config.superOwner?.[0];
  return num ? `${num}@s.whatsapp.net` : null;
}

function ownerWaLink() {
  const phone = (owner.ownerNumber || config.superOwner?.[0] || '').toString().replace(/[^0-9]/g, '');
  return brand.contact?.link || (phone ? `https://wa.me/${phone}` : null);
}

async function sendOrderCard(order, prefix = '.') {
  const target = superOwnerJid();
  if (!target || !client.socket?.user) return false;
  const body = fill(TEXT.newOrder, {
    id: order.id, plan: order.plan, price: order.price,
    buyer: order.buyerName || order.buyerPhone || TEXT.unknown,
    note: order.note ? fill(TEXT.noteLine, { note: order.note }) : '',
    ttl: ORDER_TTL_LABEL,
  });
  try {
    await actionCard(client.socket, target, {
      text: body,
      footer: fill(TEXT.approvalFooter, { botName: brand.name }),
    }, [
      { label: TEXT.approveButton, cmd: `${prefix}orderapprove ${order.id}` },
      { label: TEXT.denyButton, cmd: `${prefix}orderdeny ${order.id}` },
    ]);
    return true;
  } catch (err) {
    console.warn('[order] approval card failed, plain fallback:', err.message || err);
    try {
      await client.socket.sendMessage(target, {
        text: fill(TEXT.approvalFallback, { body, prefix, id: order.id }),
      });
      return true;
    } catch (_) { return false; }
  }
}

async function notifyBuyer(order, approved) {
  try {
    const sock = client.socket;
    if (!sock?.user) return;
    if (approved) {
      const link = ownerWaLink();
      await sock.sendMessage(order.buyerJid, {
        text: fill(TEXT.approved, {
          plan: order.plan, price: order.price,
          note: order.note ? fill(TEXT.yourNote, { note: order.note }) : '',
          next: link ? fill(TEXT.settleWithLink, { link }) : TEXT.settleReachOut,
          id: order.id,
        }),
      });
    } else {
      await sock.sendMessage(order.buyerJid, {
        text: fill(TEXT.declined, { plan: order.plan, id: order.id, prefix: config.prefix?.[0] || '.' }),
      });
    }
  } catch (_) {}
}

export default {
  name: 'order',
  aliases: ['orders', 'buyserver'],
  category: 'general',
  description: TEXT.description,
  cooldown: 15000,
  permissions: { owner: false },
  requestable: true,

  async execute({ sock, m, args, prefix }) {
    const p = prefix || '.';
    const sub = (args[0] || '').toLowerCase();

    if (sub === 'list') {
      if (!(await m.isSuperOwner)) return await m.reply.error(TEXT.superOwnerOnly);
      const all = listOrders();
      if (!all.length) return await m.reply.info(TEXT.noPending, TEXT.queueTitle);
      return await m.reply(fill(TEXT.pending, {
        rows: all.map(o => fill(TEXT.pendingRow, {
          prefix: p, id: o.id, plan: o.plan, price: o.price,
          buyer: o.buyerName || o.buyerPhone || TEXT.unknown,
          note: o.note ? fill(TEXT.noteSuffix, { note: o.note }) : '',
        })).join('\n'),
      }));
    }

    if (sub === 'approve' || sub === 'deny') {
      if (!(await m.isSuperOwner)) return await m.reply.error(TEXT.superOwnerOnly);
      const target = args[1] ? peekOrder(args[1]) : (listOrders().length === 1 ? listOrders()[0] : null);
      if (!target) {
        return await m.reply.error(args[1]
          ? fill(TEXT.noMatching, { id: args[1] })
          : fill(TEXT.pickOne, { ids: listOrders().map(o => o.id).join(', ') }));
      }
      const order = takeOrder(target.id);
      await notifyBuyer(order, sub === 'approve');
      return await m.reply.success(
        sub === 'approve'
          ? fill(TEXT.approvedOwner, { id: order.id, plan: order.plan, price: order.price })
          : fill(TEXT.declinedOwner, { id: order.id, plan: order.plan })
      );
    }

    if (!args.length) {
      const plans = allPlans().map(pl => fill(TEXT.planRow, {
        prefix: p, token: String(pl.ram).toLowerCase(), ram: pl.ram, price: pl.price,
      })).join('\n');
      return await m.reply.info(
        fill(TEXT.intro, { prefix: p, plans, ttl: ORDER_TTL_LABEL }),
        TEXT.orderTitle
      );
    }

    const plan = matchPlan(args[0]);
    if (!plan) {
      return await m.reply.error(fill(TEXT.unknownPlan, { plan: args[0], prefix: p }));
    }
    const note = args.slice(1).join(' ').slice(0, 200) || null;
    const buyerJid = m.isGroup ? m.sender : m.from;
    const buyerId = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null);
    const buyerName = m.pushName || (buyerId.number ? '+' + buyerId.number : buyerId.label);

    let order;
    try {
      order = fileOrder({ plan: String(plan.ram), price: plan.price, note, buyerJid, buyerPhone: buyerId.number || null, buyerName, chatJid: m.from });
    } catch (err) {
      return await m.reply.warn(err.message);
    }

    const delivered = await sendOrderCard(order, p);
    if (!delivered) {
      return await m.reply.warn(
        fill(TEXT.queuedUnreached, { id: order.id, plan: order.plan, price: plan.price, prefix: p })
      );
    }

    const card = new Button(sock)
      .setTitle(fill(TEXT.cardTitle, { id: order.id }))
      .setSubtitle(fill(TEXT.cardSubtitle, { ram: plan.ram, price: plan.price }))
      .setBody(fill(TEXT.filed, {
        ram: plan.ram, price: plan.price,
        note: note ? fill(TEXT.noteLine, { note }) : '',
        id: order.id, ttl: ORDER_TTL_LABEL,
      }))
      .setFooter(brand.copyright || fill(TEXT.copyright, { botName: brand.name }));
    card.addReply(TEXT.viewPlansButton, `${p}store`);
    card.addReply(fill(TEXT.mainMenuButton, { label: strings.menu.mainMenu }), `${p}menu`);
    try {
      const sent = await card.send(m.from, { quoted: m });
      if (sent) return;
    } catch (_) {}
    await m.reply.success(fill(TEXT.filedPlain, { id: order.id, ram: plan.ram, price: plan.price }));
  },
};
