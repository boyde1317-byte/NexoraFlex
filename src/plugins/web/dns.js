import { Providers } from '../../lib/webClient.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Look up DNS records for a domain.',
  usage: 'Usage: `{prefix}dns <domain>`',
  dnsLookupTitle: 'DNS LOOKUP',
  noDnsRecordsFound: 'No DNS records found for {domain}.',
  dnsRecords: '🌐 *DNS RECORDS: {domain}*\n\n',
  recordLine: '*{type}*: {data} (TTL: {recordLine})\n',
  dnsLookupFooter: 'NEXORA • DNS Lookup',
  copyData: '📋 Copy Data',
};

export default {
  name: 'dns',
  category: 'web',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const domain = args[0];
    if (!domain) return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.dnsLookupTitle);
    
    try {
      const data = await Providers.dns(domain);
      if (!data.Answer || data.Answer.length === 0) {
        return await m.reply.info(fill(TEXT.noDnsRecordsFound, { domain: domain }), TEXT.dnsLookupTitle);
      }
      
      let text = fill(TEXT.dnsRecords, { domain: domain });
      data.Answer.forEach(ans => {
        let type = 'UNKNOWN';
        if (ans.type === 1) type = 'A';
        else if (ans.type === 28) type = 'AAAA';
        else if (ans.type === 5) type = 'CNAME';
        else if (ans.type === 15) type = 'MX';
        else if (ans.type === 16) type = 'TXT';
        
        text += fill(TEXT.recordLine, { type: type, data: ans.data, recordLine: ans.TTL });
      });

      await copyResultCard(sock, m.from, {
        text,
        footer: TEXT.dnsLookupFooter,
        copyLabel: TEXT.copyData,
        copyValue: text
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(strings.common.failedAction, { action: 'DNS lookup', error: err.message }));
    }
  }
};
