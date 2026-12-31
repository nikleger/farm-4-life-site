/**
 * Rebuild the public devlog from the studio log.
 *   node scripts/build-devlog.mjs
 *   node scripts/build-devlog.mjs --dry
 * A note gets a picture when the log already hung one, or when its title
 * names something we have a real picture of. Test and git notes stay bare.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { useHandle } from './private-names.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wiki = path.resolve(site, '..', 'farm-4-life-journal', 'public', 'wiki');
const logPath = path.join(wiki, 'studio-log.html');
const mediaDir = path.join(wiki, 'media');
const dry = process.argv.includes('--dry');
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pictured = {
  'log-2026-11-22-wild-parsnip-plate-only-in-flower': {
    title: 'Wild parsnip, only in flower',
    body: 'On 9 November, pointing the camera at a young leafy rosette opened a picture of wild parsnip in full flower, because every growth stage opened the same picture. Now that picture opens only when the plant is in flower. At the rosette, bud, seed and dried stages, the camera icon dims and says “Not in flower yet.” The picture here is that looking-glass view of a flat yellow flower head in a meadow.',
    img: '../img/devlog/02_wild_parsnip.jpg',
    alt: 'A painted wild parsnip in flower, flat yellow flower heads over a meadow.',
    kind: 'Looking-glass picture · not a play still',
    cap: 'The looking-glass picture of wild parsnip, which now opens only on a plant in flower. Not a play still.',
  },
  'log-2026-10-20-hive-problems': {
    title: 'A look inside a yard hive',
    body: 'Opening a yard hive shows a picture of the colony, with five labels down the left for Stores, Water, Entrance, Lift and Space. A new hive offers Feed, Add water and Clear, and each yard hive keeps its own record, so feeding one leaves the others light. The picture here is that view: a weathered wood frame around honeycomb and bees.',
    img: '../img/devlog/01_hive_open_polaroid.jpg',
    alt: 'A weathered wood frame around honeycomb covered in bees.',
    kind: 'In-game picture',
    cap: 'The colony picture a yard hive opens on.',
  },
  'log-2026-10-19-guest-camper': {
    title: 'A guest camper takes the west cabin’s place',
    body: 'The west meadow now has a guest camper where the guest cabin stood. It is long and narrow, nine tiles by four, its door faces south onto a step that joins the lane in front of it, and the outdoor kitchen beside it is gone. The picture here is the camper as the game draws it, not a play still of it sitting in the meadow.',
    img: '../img/devlog/03_guest_camper.png',
    alt: 'A painted vintage guest camper with a wooden door, flower box and steps.',
    kind: 'As the game draws it · not a play still',
    cap: 'The guest camper as the game draws it, not a play still.',
    sprite: true,
  },
  'log-2026-10-16-ticket-18-small-rock-blocking': {
    title: 'She can walk over small stones now',
    body: 'Small stones no longer block her. Any stone 0.45 m or smaller is now a step she walks over, while boulders and the 0.6 m fieldstone piles still stop her. The picture here is a play still of the yard, with the small stone marked.',
    img: '../img/devlog/04_yard_small_stone.jpg',
    alt: 'The farm yard from above, with lanes, a fence and a small stone marked near the farmer.',
    kind: 'Play still',
    cap: 'A play still of the yard: the small stone she now steps over.',
  },
};

function placeName(text) {
  return text
    .replaceAll('Candiac', 'Saint-Philippe')
    // The site names no places.
    .replaceAll(' at Saint-Philippe', '')
    .replaceAll(' to Saint-Philippe', ' to a new home town')
    .replaceAll(' in Saint-Philippe', ' in the farm’s home town')
    .replaceAll('real Quebec ', 'real store ')
    .replaceAll('Quebec shelves', 'real store shelves')
    .replace(/<a\b[^>]*>([\s\S]*?)<\/a>/g, '$1');
}

function dated(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${months[m - 1]} ${y}`;
}

function monthName(iso) {
  const [y, m] = iso.split('-').map(Number);
  return `${months[m - 1]} ${y}`;
}

function plain(s) {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&rsquo;|&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function hasPhrase(title, phrase) {
  const escPhrase = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const word = (p) => new RegExp(`(?:^|[^a-z0-9])${p}(?:[^a-z0-9]|$)`, 'i').test(title);
  if (phrase === 'the camera' && !/^the camera\b/i.test(title)) return false;
  if (word(escPhrase)) return true;
  if (!phrase.endsWith('s')) return word(`${escPhrase}s`);
  return false;
}

const subjects = [
  ['looking-glass', 'looking_glass_field.png'],
  ['looking glass', 'looking_glass_field.png'],
  ['polaroid', 'looking_glass_field.png'],
  ['the camera', 'looking_glass_field.png'],
  ['the axe', 'tool_axe.png'],
  ['the farmer', 'farmer_0_summer.png'],
  ['chicken coop', 'chicken_coop.png'],
  ['coop', 'chicken_coop.png'],
  ['hens', 'chicken.png'],
  ['chicken', 'chicken.png'],
  ['flock', 'chicken.png'],
  ['rooster', 'chicken.png'],
  ['groundhog', 'groundhog.png'],
  ['woodchuck', 'groundhog.png'],
  ['hive', 'hive_open_polaroid_KEEP.jpg'],
  ['bees', 'hive_open_polaroid_KEEP.jpg'],
  ['rain barrel', 'rain_barrel.png'],
  ['drip', 'rain_barrel.png'],
  ['cellar', 'root_cellar.png'],
  ['hut', 'forage_hut_cutaway_full.jpg'],
  ['barn', 'barn.png'],
  ['camper', 'guest_camper.png'],
  ['cottage', 'house.png'],
  ['sold sign', '../img/cards/sold_sign.jpg'],
  ['sign comes down', '../img/cards/sold_sign.jpg'],
  ['fences', 'fence.png'],
  ['fence', 'fence.png'],
  ['footpath', 'path_tile.png'],
  ['well blocker', 'well_rain.png'],
  ['the well', 'well_rain.png'],
  ['mailbox', 'mailbox.png'],
  ['hugel', 'hugel_ew.png'],
  ['mulch', 'mulch_pile.png'],
  ['compost', 'mulch_pile.png'],
  ['soil', 'journal_soil_living.jpg'],
  ['oak', 'tree_oak_summer.png'],
  ['felled log', 'yard_long_logs_clearing.jpg'],
  ['old logs', 'yard_long_logs_clearing.jpg'],
  ['evening', 'quilt_stitch_day_cycle.png'],
  ['daylight', 'quilt_stitch_day_cycle.png'],
  ['quilt', 'quilt_board.png'],
  ['monthly statement', '../img/stills/pay_day_and_bills_960.jpg'],
  ['pays its bills', '../img/stills/pay_day_and_bills_960.jpg'],
  ['quit their job', '../img/stills/pay_day_and_bills_960.jpg'],
  ['whole bed', 'meadow_tilled.png'],
  ['tilled', 'meadow_tilled.png'],
  ['pavilion', 'wellness_pavilion.png'],
  ['slug', 'event_slug_night.jpg'],
  ['watering', 'tool_water_pour.png'],
  ['waters from', 'tool_water_pour.png'],
  ['berry bushes', 'forage_berry_bush.png'],
  ['berry bush', 'forage_berry_bush.png'],
];
for (const file of fs.readdirSync(mediaDir)) {
  let stem = '';
  if (/_macro\.jpe?g$/i.test(file)) stem = file.replace(/_macro\.jpe?g$/i, '');
  else if (/_spritesheet\.png$/i.test(file)) stem = file.replace(/_spritesheet\.png$/i, '');
  if (!stem) continue;
  subjects.push([stem.replaceAll('_', ' '), file]);
}
const reuse = {
  'guest_camper.png': '../img/devlog/03_guest_camper.png',
  'hive_open_polaroid_KEEP.jpg': '../img/devlog/01_hive_open_polaroid.jpg',
  'wild_parsnip_macro.jpg': '../img/devlog/02_wild_parsnip.jpg',
};
for (const row of subjects) if (reuse[row[1]]) row[1] = reuse[row[1]];
subjects.sort((a, b) => b[0].length - a[0].length);

function picturesFor(post) {
  if (pictured[post.id]) {
    const art = pictured[post.id];
    return [{ src: art.img, alt: art.alt, cut: !!art.sprite }];
  }
  const found = [];
  const seen = new Set();
  function add(file, alt) {
    if (!file || seen.has(file) || found.length >= 2) return;
    seen.add(file);
    const cut = /\.(png|gif)$/i.test(file);
    if (file.startsWith('../')) found.push({ src: file, alt, cut });
    else found.push({ src: `../img/devlog/journal/${file}`, alt, cut, from: path.join(mediaDir, file) });
  }
  for (const file of post.hung) add(file, post.plainTitle);
  if (!post.hung.length) {
    for (const [phrase, file] of subjects) {
      if (hasPhrase(post.plainTitle, phrase)) add(file, phrase);
    }
  }
  return found;
}

const html = fs.readFileSync(logPath, 'utf8');
const posts = [];
const re = /<section class="post" id="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g;
let hit;
while ((hit = re.exec(html))) {
  const id = hit[1];
  const block = hit[2];
  const iso = block.match(/<time datetime="(\d{4}-\d{2}-\d{2})"/)?.[1];
  const title = block.match(/<h4>([\s\S]*?)<\/h4>/)?.[1]?.trim();
  const body = block.match(/<p class="post-body">([\s\S]*?)<\/p>/)?.[1]?.trim();
  if (!iso || !title || !body) continue;
  const hung = [...block.matchAll(/src="media\/([^"]+)"/g)].map((m) => m[1]);
  posts.push({
    id,
    iso,
    title: placeName(title),
    body: placeName(body),
    plainTitle: plain(placeName(title)),
    hung,
  });
}

for (const post of posts) post.pics = picturesFor(post);

if (!dry) {
  const shrink = path.join(site, 'scratch', 'shrink_devlog.py');
  const wanted = new Map();
  for (const post of posts) {
    for (const pic of post.pics) if (pic.from) wanted.set(pic.from, pic);
  }
  for (const [from, pic] of wanted) {
    const dst = path.join(site, 'img', 'devlog', 'journal', path.basename(from));
    const run = spawnSync('python', [shrink, from, dst, '640'], { encoding: 'utf8' });
    if (run.status !== 0) throw new Error(run.stderr || `shrink failed ${from}`);
    const name = run.stdout.trim().split(/\r?\n/).pop();
    const src = `../img/devlog/journal/${name}`;
    for (const post of posts) {
      for (const other of post.pics) {
        if (other.from === from) {
          other.src = src;
          other.cut = /\.(png|gif)$/i.test(name);
        }
      }
    }
  }
}

const parts = [];
let month = '';
posts.forEach((post, i) => {
  const label = monthName(post.iso);
  if (label !== month) {
    month = label;
    parts.push(`<h2 class="month">${month}</h2>`);
  }
  const art = pictured[post.id];
  const title = art?.title ?? post.title;
  const body = art?.body ?? post.body;
  const pics = post.pics;
  const figure = pics.length
    ? `<figure class="still">${pics.map((pic) => `<img src="${pic.src}" alt="${esc(pic.alt)}" class="${pic.cut ? 'cut' : ''}" loading="lazy">`).join('')}</figure>`
    : '';
  const cls = pics.length ? 'post' : 'post words';
  parts.push(`<article class="${cls}" id="${post.id}" aria-labelledby="p${i}">${figure}<div><span class="tag">${dated(post.iso)}</span><h2 id="p${i}">${title}</h2><p>${body}</p></div></article>`);
});

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Devlog · Farm 4 Life</title>
<meta name="description" content="Notes from the making of Farm 4 Life.">
<link rel="stylesheet" href="../css/site.css">
</head>
<body>
<a class="skip" href="#main">Skip to the page</a>
<header class="strap" role="banner"><div class="strap-in">
  <a class="logo-slot" href="../" aria-label="Farm 4 Life, home"><img src="../img/logo/icon_strap_80.png" alt="" width="40" height="40"><span>Farm 4 Life</span></a>
  <nav aria-label="Site"><ul class="nav"><li><a href="../">Home</a></li><li><a href="../features/">Features</a></li><li><a href="../roadmap/">Roadmap</a></li><li><a href="../devlog/" aria-current="page">Devlog</a></li><li><a href="../press/">Press kit</a></li><li><a href="../about/">About</a></li></ul></nav>
  <details class="menu"><summary>Menu</summary><div class="vh"><a href="../">Home</a> <a href="../features/">Features</a> <a href="../roadmap/">Roadmap</a> <a href="../devlog/">Devlog</a> <a href="../press/">Press kit</a> <a href="../about/">About</a> </div></details>
</div></header>
<main id="main" class="book">
<div class="page-head"><h1 class="plate">Devlog</h1></div>
${parts.join('\n')}
</main>
<footer class="foot"><div class="foot-in">
  <div><h2>Farm 4 Life</h2><p>More farm problems than you ever wished for!</p></div>
  <div><p class="credit">by FractiousChimp at Cartload Studios</p><p><a href="mailto:studio@farm4.life">studio@farm4.life</a></p></div>
</div>
<p class="foot-line">Farm 4 Life · In development · <a href="../about/">About</a> · <a href="../press/">Press kit</a></p>
</footer>
</body>
</html>
`;

const picturedPosts = posts.filter((p) => p.pics.length);
if (dry) {
  console.log(`posts ${posts.length} pictured ${picturedPosts.length}`);
  const lines = picturedPosts.map((post) => `${post.pics.map((p) => p.src.split('/').pop()).join(' + ')} <= ${post.plainTitle}`);
  fs.writeFileSync(path.join(site, 'scratch', 'devlog-pairs.txt'), lines.join('\n'));
  console.log(`wrote scratch/devlog-pairs.txt`);
} else {
  const journal = path.join(site, 'img', 'devlog', 'journal');
  const keep = new Set();
  for (const post of posts) for (const pic of post.pics) if (pic.src.includes('/journal/')) keep.add(path.basename(pic.src));
  for (const name of fs.readdirSync(journal)) {
    if (!keep.has(name)) fs.unlinkSync(path.join(journal, name));
  }
  // The public site uses the studio handle, never a personal name.
  const signed = useHandle(page, 'FractiousChimp');
  fs.writeFileSync(path.join(site, 'devlog', 'index.html'), signed);
  console.log(`posts ${posts.length} pictured ${picturedPosts.length} files ${keep.size} bytes ${Buffer.byteLength(page)}`);
}
