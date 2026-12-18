import { Providers } from '../../lib/webClient.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search for an NPM package.',
  usage: 'Usage: `{prefix}npm <package>`',
  npmRegistryTitle: 'NPM REGISTRY',
  noDescription: 'No description.',
  npmVersionLicenseAuthor: '📦 *NPM: {name}*\n\n{description}\n\n🔖 Version: {latest}\n📝 License: {license}\n👤 Author: {authorName}\n🔗 NPM: https://www.npmjs.com/package/{name}\n🔗 Repository: {data}',
  npmFooter: 'NEXORA • NPM',
  copyInstallCommand: '📋 Copy Install Command',
  notFound: 'Package not found or error: {error}',
};

export default {
  name: 'npm',
  category: 'web',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const pkg = args[0];
    if (!pkg) return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.npmRegistryTitle);
    
    try {
      const data = await Providers.npm(pkg);
      const latest = data['dist-tags']?.latest;
      const versionData = data.versions[latest];
      
      const text = fill(TEXT.npmVersionLicenseAuthor, { name: data.name, description: data.description || TEXT.noDescription, latest: latest, license: versionData.license || 'N/A', authorName: data.author?.name || 'N/A', data: data.repository?.url?.replace('git+', '').replace('.git', '') || 'N/A' });

      await copyResultCard(sock, m.from, {
        text,
        footer: TEXT.npmFooter,
        copyLabel: TEXT.copyInstallCommand,
        copyValue: `npm install ${data.name}`
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.notFound, { error: err.message }));
    }
  }
};
