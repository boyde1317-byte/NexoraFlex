export const SCP_TEXT_CHUNK_SIZE = 3500;

export function chunkSCPText(text, maxLength = SCP_TEXT_CHUNK_SIZE) {
  const source = String(text ?? '');
  if (!source) return [];
  if (!Number.isInteger(maxLength) || maxLength < 1) {
    throw new RangeError('maxLength must be a positive integer');
  }

  const chunks = [];
  let start = 0;
  while (start < source.length) {
    let end = Math.min(start + maxLength, source.length);
    if (end < source.length) {
      const newline = source.lastIndexOf('\n', end);
      const space = source.lastIndexOf(' ', end);
      const boundary = Math.max(newline, space);
      if (boundary > start + Math.floor(maxLength * 0.6)) end = boundary + 1;
    }
    chunks.push(source.slice(start, end));
    start = end;
  }
  return chunks;
}

export function formatSCPHeader(page) {
  const title = String(page?.title || 'Untitled SCP');
  const url = String(page?.url || '');
  const tags = Array.isArray(page?.tags) && page.tags.length ? page.tags.slice(0, 6).join(', ') : 'none';
  const imageCaption = String(page?.image_caption || page?.imageCaption || '').trim();
  const lines = [
    '*SCP RANDOM FILE*',
    `*${title}*`,
    url,
    `Rating: ${page?.rating ?? 'unknown'}`,
    page?.author ? `Article author: ${page.author}` : null,
    `Tags: ${tags}`,
    imageCaption ? `Visual: ${imageCaption.slice(0, 180)}` : null,
    'Source: SCP Wiki · see linked article for license and image credits',
  ];
  return lines.filter(Boolean).join('\n');
}
