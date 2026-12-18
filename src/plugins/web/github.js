import { Providers } from '../../lib/webClient.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Get information about a GitHub repository.',
  usage: 'Usage: `{prefix}github <owner/repo>`\nExample: `{prefix}github facebook/react`',
  githubRepoTitle: 'GITHUB REPO',
  noDescriptionProvided: 'No description provided.',
  githubLanguageLicenseStars: '🐙 *GITHUB: {fullName}*\n\n{description}\n\n📝 Language: {language}\n⚖️ License: {licenseName}\n⭐ Stars: {stargazersCount}\n🍴 Forks: {forksCount}\n👁️ Watchers: {subscribersCount}\n📝 Open issues: {openIssuesCount}\n🌿 Default branch: {defaultBranch}\n📅 Created: {createdAt}\n🔄 Updated: {updatedAt}\n🔗 URL: {htmlUrl}',
  notFound: 'Repository not found or error: {error}',
};

export default {
  name: 'github',
  aliases: ['repo'],
  category: 'web',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p    = prefix || '.';
    const repo = args[0];
    if (!repo || !repo.includes('/')) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.githubRepoTitle
      );
    }

    try {
      const data = await Providers.github(repo);

      // Plain-text layout is reliable across WhatsApp clients and keeps the
      // clean, divider-free presentation without exposing native table JSON.
      const text = fill(TEXT.githubLanguageLicenseStars, { fullName: data.full_name, description: data.description || TEXT.noDescriptionProvided, language: data.language || 'N/A', licenseName: data.license?.name || 'N/A', stargazersCount: data.stargazers_count.toLocaleString(), forksCount: data.forks_count.toLocaleString(), subscribersCount: data.subscribers_count.toLocaleString(), openIssuesCount: data.open_issues_count.toLocaleString(), defaultBranch: data.default_branch || 'main', createdAt: new Date(data.created_at).toLocaleDateString('en-GB'), updatedAt: new Date(data.updated_at).toLocaleDateString('en-GB'), htmlUrl: data.html_url });
      await m.reply(text);
    } catch (err) {
      await m.reply.error(fill(TEXT.notFound, { error: err.message }));
    }
  }
};
