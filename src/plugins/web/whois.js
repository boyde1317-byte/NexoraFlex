import { Providers } from '../../lib/webClient.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Lookup WHOIS information for a domain.',
  usage: 'Usage: `{prefix}whois <domain>`',
  whoisLookupTitle: 'WHOIS LOOKUP',
  notFound: 'WHOIS lookup failed or domain not found.',
  whoisRegistrarCreationDate: '🌍 *WHOIS: {domain}*\n\n*Registrar:* {registrar}\n*Creation Date:* {creationDate}\n*Expiration Date:* {expirationDate}\n*Updated Date:* {updatedDate}\n*Status:* {status}',
  whoisFooter: 'NEXORA • WHOIS',
  copyData: '📋 Copy Data',
};

export default {
  name: 'whois',
  category: 'web',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const domain = args[0];
    if (!domain) return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.whoisLookupTitle);
    
    try {
      const data = await Providers.whois(domain);
      if (!data.status || data.status !== 'OK') throw new Error(TEXT.notFound);
      
      const result = data.whois || {};
      
      const text = fill(TEXT.whoisRegistrarCreationDate, { domain: domain, registrar: result.registrar || 'N/A', creationDate: result.creation_date ? new Date(result.creation_date).toLocaleDateString() : 'N/A', expirationDate: result.expiration_date ? new Date(result.expiration_date).toLocaleDateString() : 'N/A', updatedDate: result.updated_date ? new Date(result.updated_date).toLocaleDateString() : 'N/A', status: (result.status || []).join(', ') || 'N/A' });

      await copyResultCard(sock, m.from, {
        text,
        footer: TEXT.whoisFooter,
        copyLabel: TEXT.copyData,
        copyValue: text
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(strings.common.failedAction, { action: 'WHOIS lookup', error: err.message }));
    }
  }
};
