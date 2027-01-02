/**
 * Build the public devlog from the curated posts in devlog/posts.json.
 *   node scripts/build-devlog.mjs
 * Posts are written by hand, in the voice sheet. Add a new post at the top
 * of its month (or a new month at the top), then run this script.
 * The old generator that copied the whole studio log is kept in
 * scripts/archive/build-devlog-from-studio-log.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hideTown, useHandle } from './private-names.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(fs.readFileSync(path.join(site, 'devlog', 'posts.json'), 'utf8'));

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
const clean = (s) => esc(hideTown(s));

const count = data.months.reduce((n, m) => n + m.posts.length, 0);
const nav = data.months
  .map((m) => `<a href="#${m.id}">${esc(m.label)} <span class="n">${m.posts.length}</span></a>`)
  .join('');

const parts = [];
for (const month of data.months) {
  parts.push(`<h2 class="month" id="${month.id}">${esc(month.label)}</h2>`);
  for (const post of month.posts) {
    const hofLi = (h) => (h.url ? `<li><a href="${h.url}" target="_blank" rel="noopener"><img src="${h.img}" alt="${clean(h.name)}" loading="lazy"><span>${esc(h.name)}</span></a></li>` : `<li><img src="${h.img}" alt="${clean(h.name)}" loading="lazy"><span>${esc(h.name)}</span></li>`);
    const hofGroups = post.hof ? [{ label: post.chipsLabel || '', items: post.hof }, ...(post.hofMore || [])] : [];
    const pic = post.hof ? `<figure class="still hof">${hofGroups.map((g) => `<p class="chips-h">${esc(g.label)}</p><ul class="hof-grid">${g.items.map(hofLi).join('')}</ul>`).join('')}</figure>` : (!post.img && post.chips) ? `<figure class="still chipsonly"><p class="chips-h">${esc(post.chipsLabel || '')}</p><ul class="chips">${post.chips.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></figure>` : post.img
      ? `<figure class="still"><img src="${post.img}" alt="${clean(post.alt || '')}"${post.cut ? ' class="cut"' : post.portrait ? ' class="portrait"' : post.art ? ' class="artpiece"' : ''} loading="lazy"><figcaption><span class="kind">${esc(post.kind || 'Game art')}</span>${clean(post.cap || '')}</figcaption>${post.chips ? `<p class="chips-h">${esc(post.chipsLabel || '')}</p><ul class="chips">${post.chips.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}</figure>`
      : '';
    const cls = ['post', (post.img || post.chips || post.hof) ? '' : 'words', (post.cut || post.portrait || post.art) ? 'sprite' : '', post.letter ? 'letter' : ''].filter(Boolean).join(' ');
    const linkify = (h) => Object.entries(post.links || {}).reduce((acc, [t, u]) => acc.replace(esc(t), `<a href="${u}" rel="noopener">${esc(t)}</a>`), h);
    const body = post.body.map((p) => `<p>${linkify(clean(p))}</p>`).join('');
    parts.push(`<article class="${cls}" id="${post.id}" aria-labelledby="t-${post.id}">${pic}<div><span class="tag">${esc(post.date)}</span><h3 class="post-title" id="t-${post.id}">${clean(post.title)}</h3>${body}</div></article>`);
  }
}

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Devlog · Farm 4 Life</title>
<meta name="description" content="Notes from the making of Farm 4 Life, a cozy pixel regenerative farming game being playtested in the studio.">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Farm 4 Life">
<meta property="og:title" content="Devlog · Farm 4 Life">
<meta property="og:description" content="Notes from the making of Farm 4 Life, a cozy pixel regenerative farming game being playtested in the studio.">
<meta property="og:url" content="https://farm4.life/devlog/">
<meta property="og:image" content="https://farm4.life/img/hero/share_1200x630.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The Farm 4 Life farmyard in low sun, with the cottage, the well and the creek.">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../img/logo/icon_strap_80.png" type="image/png">
<link rel="stylesheet" href="../css/site.css">
</head>
<body>
<a class="skip" href="#main">Skip to the page</a>
<header class="strap" role="banner"><div class="strap-in">
  <a class="logo-slot" href="../" aria-label="Farm 4 Life, home"><img class="strap-wordmark" src="../img/logo/farm4life_wordmark_cream_line.png" alt="Farm 4 Life" width="190" height="33"></a>
  <nav aria-label="Site"><ul class="nav"><li><a href="../">Home</a></li><li><a href="../features/">Features</a></li><li><a href="../roadmap/">Roadmap</a></li><li><a href="../devlog/" aria-current="page">Devlog</a></li><li><a href="../press/">Press kit</a></li><li><a href="../about/">About</a></li></ul></nav>
  <details class="menu"><summary>Menu</summary><div class="vh"><a href="../">Home</a> <a href="../features/">Features</a> <a href="../roadmap/">Roadmap</a> <a href="../devlog/">Devlog</a> <a href="../press/">Press kit</a> <a href="../about/">About</a> </div></details>
</div></header>
<main id="main" class="book">
<div class="page-head"><h1 class="plate">Devlog</h1><p class="lede">${clean(data.intro)}</p></div>
<nav class="dl-months" aria-label="Months">${nav}</nav>
${parts.join('\n')}
</main>
<footer class="foot"><div class="foot-in foot3">
  <div class="foot-game"><a href="../" aria-label="Farm 4 Life, home"><img class="game-logo" src="../img/logo/farm4life_wordmark_cream_line.png" alt="Farm 4 Life" width="282" height="49" loading="lazy"></a><p>More farm problems than you wished for!</p></div>
  <div class="foot-studio"><img class="studio-logo" src="../img/logo/cartload_studios_cream.png" alt="Cartload Studios" width="176" height="102" loading="lazy"></div>
</div>
<div class="foot-row"><nav class="foot-nav" aria-label="Footer"><a href="../features/">Features</a> <span aria-hidden="true">·</span> <a href="../roadmap/">Roadmap</a> <span aria-hidden="true">·</span> <a href="../devlog/">Devlog</a> <span aria-hidden="true">·</span> <a href="../press/">Press kit</a> <span aria-hidden="true">·</span> <a href="../about/">About</a></nav><p class="credit">Made by <a href="mailto:fractiouschimp@farm4.life">FractiousChimp</a> at <a href="mailto:studio@farm4.life">Cartload Studios</a></p></div>
<p class="foot-join"><a href="mailto:studio@farm4.life?subject=Add%20me%20to%20the%20Farm%204%20Life%20list">Join our mailing list</a> to stay in the loop and join the fun! Or follow <a href="https://x.com/CartloadStudios" rel="me noopener">@CartloadStudios</a> on X.</p>
<p class="foot-line">© 2026 Cartload Studios · In studio playtesting, not public yet</p>
</footer>
<script src="../js/site-edit.js" defer></script>
</body>
</html>
`;

// The public site uses the studio handle, never a personal name.
fs.writeFileSync(path.join(site, 'devlog', 'index.html'), useHandle(page, 'FractiousChimp'));
console.log(`devlog: ${data.months.length} months, ${count} posts`);
