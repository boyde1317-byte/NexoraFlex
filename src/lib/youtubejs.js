/**
 * Node-native YouTube search through YouTube.js / InnerTube.
 *
 * This module is intentionally limited to search and metadata discovery. Media
 * downloads still use the downloader selected by downloader.js because search
 * libraries do not provide a reliable WhatsApp-ready audio/video file path.
 */
import { Innertube } from 'youtubei.js';

let clientPromise;

async function client() {
  if (!clientPromise) {
    clientPromise = Innertube.create({
      retrieve_player: false,
      enable_session_cache: true,
      lang: 'en',
      location: 'US',
    }).catch((err) => {
      clientPromise = undefined;
      throw err;
    });
  }
  return clientPromise;
}

function normalize(result) {
  const videoId = result?.video_id || result?.id;
  if (!videoId) return null;

  return {
    videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    title: String(result.title || result.untranslated_title || 'YouTube video'),
    thumbnail: result.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${videoId}/hq720.jpg`,
    duration: result.length_text?.toString?.() || result.duration?.text || result.duration || null,
    views: result.view_count?.text || result.short_view_count?.text || result.view_count || result.short_view_count || null,
    author: typeof result.author === 'string' ? result.author : result.author?.name || null,
  };
}

export async function youtubeJsSearch(query) {
  const text = String(query || '').trim();
  if (!text) throw new Error('YouTube search query is empty.');

  const page = await (await client()).search(text);
  const results = (page?.results || [])
    .filter((item) => item?.type === 'Video' || item?.video_id || item?.id)
    .map(normalize)
    .filter((item) => item?.url);

  if (!results.length) throw new Error('YouTube.js returned no video results.');
  return results;
}

export function resetYouTubeJsClient() {
  clientPromise = undefined;
}

export default youtubeJsSearch;
