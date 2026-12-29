import { MAX_TEXT_CHUNK_LENGTH } from "./config.js";

const findSplitIndex = (slice: string, limit: number): number => {
  const minPreferred = Math.floor(limit * 0.5);
  const paragraphBreak = slice.lastIndexOf("\n\n");
  if (paragraphBreak >= minPreferred) return paragraphBreak + 2;

  const lineBreak = slice.lastIndexOf("\n");
  if (lineBreak >= minPreferred) return lineBreak + 1;

  const spaceBreak = slice.lastIndexOf(" ");
  if (spaceBreak >= minPreferred) return spaceBreak + 1;

  return limit;
};

export const chunkText = (
  text: string,
  maxLength = MAX_TEXT_CHUNK_LENGTH,
): string[] => {
  const limit = Math.max(1, Math.floor(maxLength));
  if (text.length === 0) return [];
  if (text.length <= limit) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > limit) {
    const window = remaining.slice(0, limit);
    const splitAt = findSplitIndex(window, limit);
    const piece = remaining.slice(0, splitAt).trimEnd();
    if (piece.length > 0) {
      chunks.push(piece);
    } else {
      chunks.push(remaining.slice(0, limit));
      remaining = remaining.slice(limit);
      continue;
    }
    remaining = remaining.slice(splitAt).replace(/^\s+/, "");
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }

  return chunks;
};
