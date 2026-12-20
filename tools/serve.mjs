// Local preview that answers like GitHub Pages: /contact serves contact.html, /pt/ serves pt/index.html.
// Usage: node tools/serve.mjs [port]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize } from 'node:path';
const ROOT = new URL('../', import.meta.url).pathname, PORT = Number(process.argv[2] || 8123);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };
http.createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  for (const file of path.endsWith('/') ? [path + 'index.html'] : [path, path + '.html']) {
    try { const body = await readFile(ROOT + file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); return res.end(body); } catch {}
  }
  res.writeHead(404).end('Not found');
}).listen(PORT, 'localhost', () => console.log(`http://localhost:${PORT}`));
