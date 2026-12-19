// Hand-built native-flow buttons. Each helper returns the exact
// { name, buttonParamsJson } shape .test2 relays by hand, so callers can
// share the payloads without adapting them to a declarative button map.
//
// Device rule (moonson, 2026-12-19): exotic buttons (cta_reminder,
// send_location, address_message, mpm, galaxy, ...) do not paint alone.
// Always send them alongside companion buttons; a lone exotic button is
// silently dropped and the card renders as bare text.
// .sendloc, same day: send_location first in a 4-button stack did not
// paint; 6th of 7 (quick replies, cta_url, copy, reminder before it,
// address_message after) painted. Position vs stack size not isolated.

const button = (name, params) => ({ name, buttonParamsJson: JSON.stringify(params) });

export const nativeButtons = {
  quickReply: (label, id) => button('quick_reply', { display_text: label, id }),

  ctaUrl: (label, url, merchantUrl = url) =>
    button('cta_url', { display_text: label, url, merchant_url: merchantUrl }),

  openWebview: (title, url, inApp = true) =>
    button('open_webview', { title, link: { in_app_webview: inApp, url } }),

  ctaCopy: (label, code) => button('cta_copy', { display_text: label, copy_code: code }),

  ctaCall: (label, phone) => button('cta_call', { display_text: label, phone_number: phone }),

  ctaReminder: (label, id) => button('cta_reminder', { display_text: label, ...(id ? { id } : {}) }),

  ctaCancelReminder: (label, id) => button('cta_cancel_reminder', { display_text: label, ...(id ? { id } : {}) }),

  sendLocation: () => button('send_location', {}),

  addressMessage: () => button('address_message', {}),

  mpm: (productId) => button('mpm', { product_id: productId }),

  viewCatalog: (phone, productId) => button('automated_greeting_message_view_catalog', {
    business_phone_number: phone,
    catalog_product_id: productId,
  }),

  paymentDetails: (transactionId) =>
    button('wa_payment_transaction_details', { transaction_id: transactionId }),

  reviewAndPay: ({ currency = 'USD', total = 0, referenceId, phone, institution, beneficiary }) =>
    button('review_and_pay', {
      currency,
      payment_type: 'upr',
      total_amount: { value: total, offset: 100 },
      reference_id: referenceId,
      type: 'physical-goods',
      order: { status: 'pending', order_type: 'PAYMENT_REQUEST' },
      payment_settings: [{
        type: 'payment_account',
        payment_account: {
          account_type: 'digital_wallet',
          identifier_type: 'phone_number',
          identifier_value: phone,
          institution_name: institution,
          beneficiary_name: beneficiary,
        },
      }],
    }),

  galaxy: () => button('galaxy', {}),

  singleSelect: ({ title, sections, icon }) =>
    button('single_select', { title, sections, ...(icon ? { icon } : {}) }),
};

export default nativeButtons;
