/**
 * Local link check and page weight for the static site.
 * Also fails when a personal name, a draft note or the unfinished newsletter form is left in a page.
 * External URLs are not fetched.
 * Run: node scripts/check-site.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPrivateName, hasPrivateTown } from './private-names.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pages = [
  'index.html',
  'features/index.html',
  'roadmap/index.html',
  'devlog/index.html',
  'press/index.html',
  'about/index.html',
];

/** HTML + CSS, not photos. The devlog is the whole studio log, so this is higher than the old skeleton cap. */
const DOC_BUDGET = 400_000;
/** Home through About, including the approved stills. The devlog hangs real pictures, so this sits above the resized copies. */
const PAGE_BUDGET = 7_000_000;

/** Never on a public page. */
const NOT_PUBLIC = [/MOCK NOTE/, /class="mock/, /class="placeholder/, /mailerlite/i, /qu[eé]bec/i];

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function exists(abs) {
  try {
    return fs.statSync(abs).isFile();
  } catch {
    return false;
  }
}

function resolveTarget(fromFile, raw) {
  const value = raw.trim();
  if (!value || value.startsWith('#') || value.startsWith('mailto:')) return null;
  if (/^[a-z]+:/i.test(value)) return null;
  const cut = value.split('#')[0];
  if (!cut) return null;
  const base = path.dirname(path.join(root, fromFile));
  const abs = path.normalize(path.join(base, cut));
  if (!abs.startsWith(root)) return { abs, ok: false, why: 'escapes the site' };
  if (exists(abs)) return { abs, ok: true };
  const index = path.join(abs, 'index.html');
  if (exists(index)) return { abs: index, ok: true };
  return { abs, ok: false, why: 'missing' };
}

function attrs(html, name) {
  const out = [];
  const re = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'gi');
  let hit;
  while ((hit = re.exec(html))) out.push(hit[2] ?? hit[3] ?? '');
  return out;
}

function cssUrls(css) {
  const out = [];
  const re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  let hit;
  while ((hit = re.exec(css))) out.push(hit[2]);
  return out;
}

const problems = [];
let heaviest = 0;

for (const page of pages) {
  const htmlPath = path.join(root, page);
  if (!exists(htmlPath)) {
    problems.push(`${page} is missing`);
    continue;
  }
  const html = read(page);
  const htmlBytes = Buffer.byteLength(html);
  for (const left of NOT_PUBLIC) {
    const hit = html.match(left);
    if (hit) problems.push(`${page} still says "${hit[0]}"`);
  }
  if (findPrivateName(html)) problems.push(`${page} has a private name on it`);
  if (hasPrivateTown(html)) problems.push(`${page} names a private town`);
  let cssBytes = 0;
  const seen = new Set();
  for (const href of attrs(html, 'href')) {
    const target = resolveTarget(page, href);
    if (!target) continue;
    if (!target.ok) problems.push(`${page} href ${href} ${target.why}`);
    else if (target.abs.endsWith('.css')) cssBytes += fs.statSync(target.abs).size;
  }
  for (const src of attrs(html, 'src')) {
    const target = resolveTarget(page, src);
    if (!target) continue;
    if (!target.ok) problems.push(`${page} src ${src} ${target.why}`);
    else seen.add(target.abs);
  }
  const styles = attrs(html, 'href').filter((href) => href.includes('.css'));
  for (const href of styles) {
    const target = resolveTarget(page, href);
    if (!target?.ok) continue;
    const cssRel = path.relative(root, target.abs).replaceAll('\\', '/');
    for (const url of cssUrls(read(cssRel))) {
      const asset = resolveTarget(cssRel, url);
      if (!asset) continue;
      if (!asset.ok) problems.push(`${cssRel} url ${url} ${asset.why}`);
      else seen.add(asset.abs);
    }
  }
  const doc = htmlBytes + cssBytes;
  let images = 0;
  for (const file of seen) images += fs.statSync(file).size;
  const total = doc + images;
  heaviest = Math.max(heaviest, total);
  if (doc > DOC_BUDGET) problems.push(`${page} html+css is ${doc} bytes, budget ${DOC_BUDGET}`);
  if (total > PAGE_BUDGET) problems.push(`${page} weighs ${total} bytes, budget ${PAGE_BUDGET}`);
  console.log(`${page} html+css ${doc} images ${images} total ${total}`);
}

if (problems.length) {
  for (const line of problems) console.error(line);
  process.exit(1);
}
console.log(`site links ok, heaviest page ${heaviest} bytes`);
