/** People and towns that never go on the site. Kept as hashes so this file does not print them. */
import { createHash } from 'node:crypto';

const FIRST = new Set(['d6b4ff43f08cb812', '3e2d7ad3c4d9fb93', 'a108d6d354a18ab7']);
const LAST = new Set(['2fb838e4b57e27f9']);
const TOWN = new Set(['d129d89adf989c38', 'cb907a0ff57be71a']);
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

/** True when the text names a private town, any case, also inside a link such as at-some-town. */
export function hasPrivateTown(text) {
  const words = [...text.matchAll(/[A-Za-z]+/g)];
  return words.some((w, i) => {
    if (TOWN.has(hash(w[0]))) return true;
    const next = words[i + 1];
    return !!next && next.index === w.index + w[0].length + 1 && text[next.index - 1] === '-' && TOWN.has(hash(`${w[0]}-${next[0]}`));
  });
}

/** Reword a private town: "at X" goes, "to X" is a new home town, "in X" is the farm's home town. */
export function hideTown(text) {
  const said = { at: '', to: ' to a new home town', in: ' in the farm’s home town' };
  return text.replace(/ (at|to|in) ([A-Z][a-z]+(?:-[A-Z][a-z]+)?)/g, (all, how, name) => {
    if (TOWN.has(hash(name))) return said[how];
    const [head, tail] = name.split('-');
    return tail && TOWN.has(hash(head)) ? `${said[how]}-${tail}` : all;
  });
}
