#!/usr/bin/env node
// Tiny local preview server for the built RigMile UK site. Zero dependencies.
// Serves dist/ under the configured base path (e.g. http://localhost:4173/rigmile/).

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '..', 'dist');
const infoPath = path.join(DIST, 'build-info.json');
if (!fs.existsSync(infoPath)) {
  console.error('dist/build-info.json not found — run `npm run build` first.');
  process.exit(1);
}
const info = JSON.parse(fs.readFileSync(infoPath, 'utf8'));
const base = info.basePath;
const port = Number(process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${port}`);
    let pathname = decodeURIComponent(url.pathname);
    if (base !== '/' && pathname === '/') {
      res.writeHead(302, { location: base });
      res.end();
      return;
    }
    if (!pathname.startsWith(base)) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('Not found (site is mounted at ' + base + ')');
      return;
    }
    let rel = pathname.slice(base.length);
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const target = path.resolve(DIST, rel);
    if (!target.startsWith(DIST)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      const notFound = path.join(DIST, '404.html');
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(notFound));
      return;
    }
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream' });
    fs.createReadStream(target).pipe(res);
  } catch (err) {
    res.writeHead(500, { 'content-type': 'text/plain' });
    res.end('Server error: ' + err.message);
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`RigMile UK preview: http://localhost:${port}${base}`);
});
