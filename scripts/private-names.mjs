/** Names that never go on the site. Kept as hashes so this file does not print them. */
import { createHash } from 'node:crypto';

const FIRST = new Set(['d6b4ff43f08cb812', '3e2d7ad3c4d9fb93', 'a108d6d354a18ab7']);
const LAST = new Set(['2fb838e4b57e27f9']);
const hash = (word) => createHash('sha256').update(word.toLowerCase()).digest('hex').slice(0, 16);
const WORD = /\b[A-Za-z]+\b/g;

/** The first private name in the text, any case, or null. */
export function findPrivateName(text) {
  for (const [word] of text.matchAll(WORD)) {
    const h = hash(word);
    if (FIRST.has(h) || LAST.has(h)) return word;
  }
  return null;
}

/** Swap a first name, with its last name if that follows, for the public handle. */
export function useHandle(text, handle) {
  return text.replace(/\b([A-Z][a-z]+)\b(?: ([A-Z][a-z]+)\b)?/g, (all, a, b) => {
    if (FIRST.has(hash(a))) return b && !LAST.has(hash(b)) ? `${handle} ${FIRST.has(hash(b)) ? handle : b}` : handle;
    if (b && FIRST.has(hash(b))) return `${a} ${handle}`;
    return all;
  });
}
