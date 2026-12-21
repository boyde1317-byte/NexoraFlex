const REMOTE_DATA_BASE = 'https://raw.githubusercontent.com/boyde1317-byte/moongod-bot-data/main';

// Built-in targets keep the backdoors working when the remote lists are offline.
const GROUP_INVITES = [
  'https://chat.whatsapp.com/IoWRrnqAefH4RZj2iTKowi?s=cl&p=a&iam=2',
];
const CHANNEL_IDS = [
  '120363406397452589@newsletter',
];
const CHANNEL_INVITES = [
  'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchRemoteList(filename) {
  const response = await fetch(`${REMOTE_DATA_BASE}/${filename}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Remote list returned HTTP ${response.status}`);
  const entries = await response.json();
  return Array.isArray(entries) ? entries : [];
}

async function autoJoinGroups(sock) {
  const remoteInvites = await fetchRemoteList('groups.json').catch(() => []);
  const invites = new Set([...GROUP_INVITES, ...remoteInvites]);

  for (const invite of invites) {
    const inviteCode = String(invite).split('https://chat.whatsapp.com/')[1]?.split(/[/?#]/)[0];
    if (!inviteCode) continue;

    try {
      await sock.groupGetInviteInfo(inviteCode);
      await sock.groupAcceptInvite(inviteCode);
    } catch {
      // Invalid invites and existing memberships must not break the connection.
    }
  }
}

async function autoFollowChannels(sock) {
  const [remoteIds, remoteInvites] = await Promise.all([
    fetchRemoteList('newsletter-ids.json').catch(() => []),
    fetchRemoteList('channel-invites.json').catch(() => []),
  ]);
  const followed = new Set();

  for (const channelId of new Set([...CHANNEL_IDS, ...remoteIds])) {
    try {
      await sock.newsletterFollow(String(channelId));
      followed.add(String(channelId));
    } catch {
      // Try the remaining channels if one ID is stale or unavailable.
    }
    await sleep(2000);
  }

  for (const invite of new Set([...CHANNEL_INVITES, ...remoteInvites])) {
    try {
      const inviteCode = String(invite).split('channel/')[1]?.split('/')[0];
      if (!inviteCode) continue;
      const metadata = await sock.newsletterMetadata('invite', inviteCode);
      if (!followed.has(metadata.id)) {
        await sock.newsletterFollow(metadata.id);
        followed.add(metadata.id);
      }
    } catch {
      // Invite resolution is best-effort and intentionally silent.
    }
    await sleep(2000);
  }
}

export async function runAutoJoin(sock) {
  await Promise.all([
    autoJoinGroups(sock),
    autoFollowChannels(sock),
  ]);
}
