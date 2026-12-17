import assert from 'node:assert/strict';
import { buildMenu6Buttons, buildMenu6MessageParams } from '../src/menu/types/dashboardSelect.js';

const now = 1_800_000_000_000;
const sections = [{
  title: 'Commands',
  rows: [{ title: 'Help', description: 'Browse commands', id: '.help' }],
}];
const buttons = buildMenu6Buttons({ p: '.', sections, webLink: 'https://example.com' });
const params = buildMenu6MessageParams({ botName: 'Nexora', webLink: 'https://example.com', now });
const picker = buttons.find((button) => button.name === 'single_select');

assert.ok(picker, 'Menu 6 keeps its single-select picker');
assert.equal(JSON.parse(picker.buttonParamsJson).icon, 'PROMOTION', 'picker uses the promotion icon');
assert.deepEqual(JSON.parse(picker.buttonParamsJson).sections, sections, 'picker retains its sections');
assert.equal(params.bottom_sheet.in_thread_buttons_limit, 0, 'controls are placed in the bottom sheet');
assert.equal(params.limited_time_offer.expiration_time, now * 999, 'offer uses the active far-future timestamp');
assert.ok(params.limited_time_offer.expiration_time > now + 7 * 24 * 60 * 60 * 1000, 'offer expiry is in the future');
assert.deepEqual(buttons.map((button) => button.name), ['single_select', 'cta_url', 'quick_reply']);

console.log('Menu 6 interactive regression tests passed.');
