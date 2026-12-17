import assert from 'node:assert/strict';
import { buildOrderCardPayload } from '../src/lib/responseRenderer.js';

const payload = buildOrderCardPayload({
  orderText: 'Nexora response',
  thumbnail: Buffer.from('image'),
  orderTitle: 'NEXORA MD',
  sellerJid: '15551234567@s.whatsapp.net',
});

assert.equal(payload.orderText, 'Nexora response');
assert.equal(payload.itemCount, 2027, 'order card reports 2,027 items');
assert.equal(payload.totalAmount1000, 999_990, '999.99 is encoded in thousandths');
assert.equal(payload.totalCurrencyCode, 'BTC', 'order card uses BTC');
assert.equal(payload.orderTitle, 'NEXORA MD');

console.log('switchresp order-card regression tests passed.');
