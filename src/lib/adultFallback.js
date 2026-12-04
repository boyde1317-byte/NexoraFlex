/**
 * Adult downloader fallbacks.
 *
 * Direct downloads use the repository's self-hosted yt-dlp bridge. Search can
 * optionally use Apify's adult-video actor when a site's HTML parser returns
 * no rows. Neither fallback bypasses login, paywalls, DRM, or geo-blocks.
 */
import { ytdlpDownload, cleanupDownload } from './ytdlp.js';

const SEARCH_TIMEOUT_MS = 45000;
const ADULT_HOSTS = new Set([
  'pornhub.com',
  'www.pornhub.com',
  'xvideos.com',
  'www.xvideos.com',
  'xnxx.com',
  'www.xnxx.com',
  'chaturbate.com',
  'www.chaturbate.com',
  'youporn.com',
  'www.youporn.com',
  'xhamster.com',
  'www.xhamster.com',
]);

export function isAdultVideoUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    return (url.protocol === 'https:' || url.protocol === 'http:') && ADULT_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Download an allowlisted adult URL through local yt-dlp.
 * The caller owns the returned temporary directory and must clean it up.
 */
export async function adultYtdlpDownload(url, options = {}) {
  if (!isAdultVideoUrl(url)) throw new Error('Only supported adult-video domains can use this fallback.');
  const result = await ytdlpDownload(url, {
    mode: 'video',
    maxHeight: 720,
    timeoutMs: options.timeoutMs || 240000,
  });
  const maxBytes = options.maxBytes || 50 * 1024 * 1024;
  if (result.sizeBytes > maxBytes) {
    await cleanupDownload(result.dir);
    throw new Error(`the video is ${(result.sizeBytes / 1024 / 1024).toFixed(0)} MB; the limit is ${(maxBytes / 1024 / 1024).toFixed(0)} MB`);
  }
  return result;
}

/**
 * Search public adult-video metadata through Apify when configured.
 * Returns [] when the optional service is not configured or has no usable rows.
 */
export async function adultApiSearch(query, { site, maxItems = 10 } = {}) {
  const token = process.env.APIFY_API_TOKEN || process.env.APIFY_TOKEN;
  if (!token || !query?.trim()) return [];

  const res = await fetch(
    'https://api.apify.com/v2/acts/recordsdata~adult-video-cam-scraper/run-sync-get-dataset-items',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        mode: 'videos',
        sites: site ? [site] : ['pornhub', 'xvideos', 'xnxx'],
        queries: [query.trim()],
        maxItems,
        includeThumbnails: false,
        enrichProfiles: false,
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    },
  );
  if (!res.ok) throw new Error(`Apify search returned HTTP ${res.status}`);

  const rows = await res.json();
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => ({
    title: row.title || row.name || 'Untitled video',
    url: row.url || row.videoUrl || row.link || row.pageUrl || '',
    duration: row.duration || row.durationText || '',
    views: row.views || row.viewCount || '',
    quality: row.quality || '',
    info: row.site || row.platform || '',
  })).filter((row) => /^https?:\/\//i.test(row.url)).slice(0, maxItems);
}

export { cleanupDownload };
