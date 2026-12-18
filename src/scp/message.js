import { fill } from '../../config/strings.js';

// Edit text here
const TEXT = {
  maxlengthMustBePositive: "maxLength must be a positive integer",
  labelScpRandomFile: "*SCP RANDOM FILE*",
  labelTitle: "*{title}*",
  labelRatingRating: "Rating: {rating}",
  labelArticleAuthorAuthor: "Article author: {author}",
  labelTagsTags: "Tags: {tags}",
  labelVisualImagecaption: "Visual: {imageCaption}",
  labelSourceScpWikiSee: "Source: SCP Wiki · see linked article for license and image credits",
  untitled: "Untitled SCP",
  noTags: "none",
  unknownRating: "unknown",
};

export const SCP_TEXT_CHUNK_SIZE = 3500;

export function chunkSCPText(text, maxLength = SCP_TEXT_CHUNK_SIZE) {
  const source = String(text ?? '');
  if (!source) return [];
  if (!Number.isInteger(maxLength) || maxLength < 1) {
    throw new RangeError(TEXT.maxlengthMustBePositive);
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
  const title = String(page?.title || TEXT.untitled);
  const url = String(page?.url || '');
  const tags = Array.isArray(page?.tags) && page.tags.length ? page.tags.slice(0, 6).join(', ') : TEXT.noTags;
  const imageCaption = String(page?.image_caption || page?.imageCaption || '').trim();
  const lines = [
    TEXT.labelScpRandomFile,
    fill(TEXT.labelTitle, { title }),
    url,
    fill(TEXT.labelRatingRating, { rating: (page?.rating ?? TEXT.unknownRating) }),
    page?.author ? fill(TEXT.labelArticleAuthorAuthor, { author: (page.author) }) : null,
    fill(TEXT.labelTagsTags, { tags }),
    imageCaption ? fill(TEXT.labelVisualImagecaption, { imageCaption: (imageCaption.slice(0, 180)) }) : null,
    TEXT.labelSourceScpWikiSee,
  ];
  return lines.filter(Boolean).join('\n');
}
