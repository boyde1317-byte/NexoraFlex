import { Providers, webClient } from '../../lib/webClient.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Get the latest release of a GitHub repository.',
  usage: 'Usage: `{prefix}release <owner/repo>`\nExample: `{prefix}release facebook/react`',
  githubReleaseTitle: 'GITHUB RELEASE',
  latestReleaseRepositoryPublished: '📦 *LATEST RELEASE: {name}*\n🔗 Repository: {repo}\n\n*Published:* {publishedAt}\n*URL:* {htmlUrl}\n\n',
  assets: '*Assets:*\n',
  mb: '• {assetName} ({asset} MB)\n  {browserDownloadUrl}\n',
  noDownloadableAssetsFound: '_No downloadable assets found._',
  gitHubReleasesApiFooter: 'GitHub Releases API',
  copyLink: '📋 Copy Link',
  failed: 'Failed to fetch release (maybe no releases exist?): {error}',
};

export default {
  name: 'githubrelease',
  aliases: ['ghrelease', 'release'],
  category: 'download',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const repo = args[0];
    if (!repo || !repo.includes('/')) {
      return await m.reply.info(fill(TEXT.usage, { prefix: prefix }), TEXT.githubReleaseTitle);
    }

    try {
      const { data } = await webClient.fetch(`https://api.github.com/repos/${repo}/releases/latest`, { useCache: true });
      
      let text = fill(TEXT.latestReleaseRepositoryPublished, { name: data.name || data.tag_name, repo: repo, publishedAt: new Date(data.published_at).toLocaleDateString(), htmlUrl: data.html_url });

      if (data.assets && data.assets.length > 0) {
        text += TEXT.assets;
        data.assets.slice(0, 5).forEach(asset => {
          text += fill(TEXT.mb, { assetName: asset.name, asset: (asset.size / 1024 / 1024).toFixed(2), browserDownloadUrl: asset.browser_download_url });
        });
      } else {
        text += TEXT.noDownloadableAssetsFound;
      }

      await copyResultCard(sock, m.from, {
        text,
        footer: TEXT.gitHubReleasesApiFooter,
        copyLabel: TEXT.copyLink,
        copyValue: data.html_url
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
