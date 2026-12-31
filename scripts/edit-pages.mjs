/**
 * The writing side of the local text editor (js/site-edit.js). Used by scripts/serve.mjs only.
 * markPage() marks the text that may be edited in the copy the browser gets. savePage() puts changed
 * text back in the file, touching nothing else. Devlog posts go to devlog/posts.json, then the page is rebuilt.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEVLOG = 'devlog/index.html';
const POSTS = 'devlog/posts.json';
const BUILDER = 'scripts/build-devlog.mjs';
const PAGES = ['index.html', 'features/index.html', 'roadmap/index.html', DEVLOG, 'press/index.html', 'about/index.html'];

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
/** Text with anything else inside it (a picture, a list) stays locked. */
const INLINE = new Set(['a', 'b', 'strong', 'i', 'em', 'br']);
const TAG = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(\/?)([a-z][a-z0-9]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/gi;

export class Refused extends Error {}

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const write = (rel, text) => fs.writeFileSync(path.join(root, rel), text);

/** The page's own file, and for the devlog the posts behind it. */
function version(rel) {
  const hash = createHash('sha256').update(read(rel));
  if (rel === DEVLOG) hash.update(read(POSTS));
  return hash.digest('hex');
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
function decode(s) {
  return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : (NAMED[name.toLowerCase()] ?? all));
}
const encode = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = (html) => decode(html.replace(TAG, '')).replace(/\s+/g, ' ').trim();

const attr = (attrs, name) => attrs.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'))?.[1] ?? '';
const has = (el, cls) => el.classes.includes(cls);

/** Every element with where it starts and ends in the file. Throws when the tags do not pair up. */
function elements(html) {
  const all = [];
  const open = [];
  for (const m of html.matchAll(TAG)) {
    if (!m[2]) continue;
    const name = m[2].toLowerCase();
    if (m[1]) {
      const el = open.pop();
      if (el?.name !== name) throw new Refused(`the page has a </${name}> that does not match its opening tag`);
      el.innerEnd = m.index;
      el.end = m.index + m[0].length;
    } else {
      const el = {
        name,
        tag: m[0],
        id: attr(m[3], 'id'),
        classes: attr(m[3], 'class').split(/\s+/).filter(Boolean),
        parents: [...open],
        start: m.index,
        innerStart: m.index + m[0].length,
      };
      all.push(el);
      if (!VOID.has(name) && !m[3].endsWith('/')) open.push(el);
    }
  }
  if (open.length) throw new Refused(`the page never closes its <${open.at(-1).name}>`);
  return all.filter((el) => el.end);
}

/** What kind of editable text an element is, or null when it stays locked. */
function kindOf(el) {
  const parent = el.parents.at(-1);
  const inside = (name) => el.parents.some((p) => p.name === name);
  if (inside('footer')) return el.name === 'p' && parent && has(parent, 'foot-game') ? 'tagline' : null;
  if (!inside('main') || inside('nav') || el.parents.some((p) => has(p, 'jump'))) return null;
  if (el.name === 'p') return has(el, 'tagline') ? 'tagline' : 'paragraph';
  if (/^h[1-4]$/.test(el.name)) return 'heading';
  if (el.name === 'figcaption') return 'caption';
  if (el.name === 'td') return 'text';
  if (el.name === 'span' && ['t', 'b', 'i'].some((c) => has(el, c)) && el.parents.some((p) => has(p, 'card'))) return 'card';
  if (el.name === 'div' && el.parents.some((p) => has(p, 'pillars'))) return 'card';
  if (el.name === 'span' && el.parents.some((p) => has(p, 'notes'))) return 'text';
  return null;
}

/** The editable pieces of a page, in order. A piece is edited by its number, checked against the page version. */
function pieces(rel, html) {
  const found = [];
  const posts = rel === DEVLOG ? JSON.parse(read(POSTS)) : null;
  const bodyCount = new Map();
  for (const el of elements(html)) {
    const kind = kindOf(el);
    if (!kind) continue;
    let from = el.innerStart;
    if (kind === 'caption') {
      // The "Screenshot" / "Game art" label stays locked. The words after it are the caption.
      const label = html.slice(from, el.innerEnd).match(/^\s*<span class="kind">[^<]*<\/span>/);
      if (label) from += label[0].length;
    }
    const inner = html.slice(from, el.innerEnd);
    if (!plain(inner)) continue;
    if ([...inner.matchAll(TAG)].some((m) => !m[2] || !INLINE.has(m[2].toLowerCase()))) continue;
    const piece = { kind, el, from, to: el.innerEnd, inner, wrap: from !== el.innerStart };
    if (posts && kind !== 'tagline') {
      piece.field = devlogField(posts, el, kind, bodyCount);
      // Locked when it is not from posts.json, or the page was not rebuilt since posts.json changed.
      if (!piece.field || piece.field.get().replace(/\s+/g, ' ').trim() !== plain(inner)) continue;
    }
    piece.split = kind === 'paragraph' && (posts ? piece.field.body : !el.classes.length);
    found.push(piece);
  }
  return { found, posts };
}

/** Where a piece of the devlog page lives in posts.json. */
function devlogField(posts, el, kind, bodyCount) {
  const on = (obj, key) => obj && typeof obj[key] === 'string' && { get: () => obj[key], set: ([text]) => { obj[key] = text; } };
  if (kind === 'paragraph' && has(el, 'lede')) return on(posts, 'intro');
  if (kind === 'heading' && has(el, 'month')) return on(posts.months.find((m) => m.id === el.id), 'label');
  const article = el.parents.findLast((p) => p.name === 'article');
  const post = article && posts.months.flatMap((m) => m.posts).find((p) => p.id === article.id);
  if (!post) return null;
  if (kind === 'heading') return on(post, 'title');
  if (kind === 'caption') return on(post, 'cap');
  if (kind !== 'paragraph') return null;
  const i = bodyCount.get(post) ?? 0;
  bodyCount.set(post, i + 1);
  if (typeof post.body[i] !== 'string') return null;
  // The slot keeps its place while other paragraphs of the post are split or removed. savePage() flattens it.
  return { body: post, get: () => post.body[i], set: (texts) => { post.body[i] = texts; } };
}

/** Which file an address shows, when it is one of the pages. */
export function pageFor(urlPath) {
  const rel = `${urlPath.replace(/^\/+/, '')}${urlPath.endsWith('/') ? 'index.html' : ''}`;
  return PAGES.includes(rel) ? rel : null;
}

/** The page for the browser: the same page with its version and a number on each piece of editable text. */
export function markPage(rel) {
  const html = read(rel);
  try {
    let out = html;
    const { found } = pieces(rel, html);
    for (let n = found.length - 1; n >= 0; n--) {
      const p = found[n];
      const mark = ` data-edit="${n}" data-edit-kind="${p.kind}"${p.split ? ' data-edit-split' : ''}`;
      out = p.wrap
        ? `${out.slice(0, p.from)}<span${mark}>${p.inner}</span>${out.slice(p.to)}`
        : `${out.slice(0, p.el.innerStart - 1)}${mark}${out.slice(p.el.innerStart - 1)}`;
    }
    return out.replace('</head>', `<meta name="site-edit" content="${version(rel)}">\n</head>`);
  } catch (e) {
    console.error(`${rel}: not editable, ${e.message}`);
    return html;
  }
}

/** Text from the browser. Only links and bold that were already in this piece are kept. */
function tidy(html, piece) {
  const inPage = [...piece.inner.matchAll(TAG)].filter((m) => !m[1]).map((m) => decode(m[0]).toLowerCase());
  const keepNbsp = decode(piece.inner).includes('\u00a0');
  // Some pages spell an apostrophe &#x27;. Keep the file's own way, so only the changed words change.
  const codedQuotes = piece.inner.includes('&#x27;');
  let out = '';
  let at = 0;
  const open = [];
  const text = (s) => {
    const t = decode(s.replace(/&(?!(?:#x[0-9a-f]+|#\d+|[a-z]+);)/gi, '&amp;')).replace(/[\r\n\t]+/g, ' ');
    const safe = encode(keepNbsp ? t : t.replace(/\u00a0/g, ' '));
    return codedQuotes ? safe.replace(/'/g, '&#x27;') : safe;
  };
  for (const m of html.matchAll(TAG)) {
    out += text(html.slice(at, m.index));
    at = m.index + m[0].length;
    if (!m[2]) continue;
    const name = m[2].toLowerCase();
    if (m[1]) {
      const was = open.pop();
      if (was?.keep) out += `</${name}>`;
    } else if (inPage.includes(decode(m[0]).toLowerCase())) {
      out += m[0];
      if (!VOID.has(name)) open.push({ keep: true });
    } else {
      if (VOID.has(name)) out += ' ';
      else open.push({ keep: false });
    }
  }
  out += text(html.slice(at));
  return out.replace(/ {2,}/g, ' ').replace(/<(a|b|strong|i|em)\b[^>]*><\/\1>/g, '').trim();
}

function rebuildDevlog() {
  const r = spawnSync(process.execPath, [BUILDER], { cwd: root, encoding: 'utf8', timeout: 30_000, windowsHide: true });
  if (r.status !== 0) throw new Refused(`the devlog could not be rebuilt: ${(r.stderr || '').trim().slice(0, 300)}`);
}

/** What check-site says now, or an empty string when it passes. */
function siteProblem() {
  const r = spawnSync(process.execPath, ['scripts/check-site.mjs'], { cwd: root, encoding: 'utf8', timeout: 30_000, windowsHide: true });
  return r.status === 0 ? '' : (r.stderr || 'check-site did not finish').trim().slice(0, 500);
}

/** edits: [{ n, parts: [html, ...] }]. More than one part means the paragraph was split. */
export function savePage(urlPath, loaded, edits) {
  const rel = pageFor(String(urlPath));
  if (!rel) throw new Refused('this page cannot be edited here');
  if (!Array.isArray(edits) || !edits.length) throw new Refused('there is nothing to save');
  if (loaded !== version(rel)) throw new Refused('the file changed since this page loaded');

  const html = read(rel);
  const { found, posts } = pieces(rel, html);
  const changes = edits.map(({ n, parts }) => {
    const piece = found[n];
    if (!piece || !Array.isArray(parts) || !parts.every((p) => typeof p === 'string')) throw new Refused('the page and its file do not match');
    const clean = parts.map((p) => tidy(p, piece)).filter((p) => plain(p));
    if (!clean.length && !piece.split) throw new Refused(`"${plain(piece.inner).slice(0, 60)}" cannot be left empty`);
    if (clean.length > 1 && !piece.split) throw new Refused('only plain paragraphs can be split');
    return { piece, clean };
  });
  if (new Set(changes.map((c) => c.piece)).size !== changes.length) throw new Refused('the same text was sent twice');

  const files = new Map();
  const now = (file) => files.get(file) ?? read(file);

  // This page's own text, last piece first so the earlier positions still hold.
  let page = html;
  for (const { piece, clean } of changes.filter((c) => !c.piece.field && c.piece.kind !== 'tagline').sort((a, b) => b.piece.from - a.piece.from)) {
    if (clean.length) {
      page = page.slice(0, piece.from) + clean.join(`</${piece.el.name}>\n${piece.el.tag}`) + page.slice(piece.to);
    } else {
      const rest = page.slice(piece.el.end);
      page = page.slice(0, piece.el.start) + (/(^|\n)$/.test(page.slice(0, piece.el.start)) ? rest.replace(/^\n/, '') : rest);
    }
  }
  if (page !== html) files.set(rel, page);

  // Devlog posts.
  const inPosts = changes.filter((c) => c.piece.field);
  for (const { piece, clean } of inPosts) piece.field.set(clean.map(plain));
  for (const post of new Set(inPosts.map((c) => c.piece.field.body).filter(Boolean))) {
    post.body = post.body.flat();
    if (!post.body.length) throw new Refused(`the post "${post.title}" needs at least one paragraph`);
  }
  if (inPosts.length) files.set(POSTS, JSON.stringify(posts, null, 2) + (read(POSTS).endsWith('\n') ? '\n' : ''));

  // The tagline is one line used on every page, in the footers and in the link previews: change it everywhere.
  const taglines = changes.filter((c) => c.piece.kind === 'tagline');
  if (new Set(taglines.map((c) => plain(c.clean[0]))).size > 1) throw new Refused('the tagline was changed in two different ways');
  if (taglines.length) {
    const before = taglines[0].piece.inner.trim();
    const after = encode(plain(taglines[0].clean[0])).replace(/"/g, '&quot;');
    for (const file of PAGES.filter((p) => p !== DEVLOG)) {
      const text = now(file);
      if (text.includes(before)) files.set(file, text.replaceAll(before, () => after));
    }
    const builder = now(BUILDER);
    if (!builder.includes(before)) throw new Refused(`the tagline is not in ${BUILDER}, so the devlog would keep the old one`);
    // The builder keeps the page in a template string.
    files.set(BUILDER, builder.replaceAll(before, () => after.replace(/[\\`]|\$\{/g, '\\$&')));
  }

  // Check the new pages still read well before anything is written.
  for (const [file, text] of files) if (file.endsWith('.html')) elements(text);
  const old = new Map([...files.keys(), DEVLOG].map((file) => [file, read(file)]));
  try {
    for (const [file, text] of files) write(file, text);
    if (inPosts.length || taglines.length) rebuildDevlog();
  } catch (e) {
    for (const [file, text] of old) write(file, text);
    throw e;
  }

  // Features and Roadmap repeat some cards. Say where the old words are still in use.
  const alsoOn = PAGES.filter((file) => file !== rel && changes.some((c) => c.piece.kind !== 'tagline' && plain(c.piece.inner).length > 20 && read(file).includes(`>${c.piece.inner}<`)));
  return { files: [...files.keys()], alsoOn, problem: siteProblem() };
}
