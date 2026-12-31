/**
 * Local preview of the static site, with the text editor (js/site-edit.js). Bound to this machine only.
 *   node scripts/serve.mjs
 * Opens at http://127.0.0.1:5177/
 * Edit, then Save, on a page writes the text back into the site's files. See scripts/edit-pages.mjs.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { markPage, pageFor, Refused, savePage } from './edit-pages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const host = '127.0.0.1';
const port = Number(process.env.PORT) || 5177;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

/** Saves come from our own pages on this machine only, never from another website open in the browser. */
const own = [`127.0.0.1:${port}`, `localhost:${port}`];
function isOwn(req) {
  return own.includes(req.headers.host) && req.headers.origin === `http://${req.headers.host}` && /^application\/json\b/.test(req.headers['content-type'] || '');
}

function save(req, res) {
  const answer = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'POST' || !isOwn(req)) {
    req.resume();
    answer(403, { error: 'saves are only taken from the site on this computer' });
    return;
  }
  const chunks = [];
  let size = 0;
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > 2_000_000) req.destroy();
    else chunks.push(chunk);
  });
  req.on('end', () => {
    try {
      const { page, version, edits } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const done = savePage(page, version, edits);
      console.log(`saved ${done.files.join(', ')}`);
      answer(200, done);
    } catch (e) {
      if (!(e instanceof Refused)) console.error(e);
      answer(e instanceof Refused ? 409 : 500, { error: e.message });
    }
  });
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/__save-text') {
    save(req, res);
    return;
  }
  const page = pageFor(urlPath);
  if (page && fs.existsSync(path.join(root, page))) {
    res.writeHead(200, { 'content-type': types['.html'], 'cache-control': 'no-store' });
    res.end(markPage(page));
    return;
  }
  const rel = urlPath.endsWith('/') ? `${urlPath}index.html` : urlPath;
  const full = path.resolve(root, `.${rel}`);
  if (!full.startsWith(root) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(full).toLowerCase();
  res.writeHead(200, {
    'content-type': types[ext] || 'application/octet-stream',
    'cache-control': 'no-cache',
  });
  fs.createReadStream(full).pipe(res);
});

server.on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.error(`Port ${port} is already in use, so the site may already be open at http://${host}:${port}/`);
  process.exit(1);
});
server.listen(port, host, () => {
  console.log(`site at http://${host}:${port}/`);
});
