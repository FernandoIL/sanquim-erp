// Servidor local SEM precisar de banco externo nem Netlify CLI.
// Usa PGlite (PostgreSQL rodando dentro do Node) e guarda os dados em ./.data
//
//   npm run local            -> http://localhost:8888
//   npm run local -- --fresh -> apaga os dados locais e começa do zero
//
// Para produção use o Netlify (veja o README).
import http from 'node:http';
import { readFile, rm, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { Database, PGliteAdapter, setDatabase } from '../server/db.mjs';
import { handle } from '../server/app.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const dataDir = process.env.PGLITE_DIR || path.join(root, '.data');
const port = Number(process.env.PORT) || 8888;

if (process.argv.includes('--fresh')) await rm(dataDir, { recursive: true, force: true });
if (process.env.PGLITE_DIR !== 'memory') await mkdir(dataDir, { recursive: true });

const pg = new PGlite(process.env.PGLITE_DIR === 'memory' ? undefined : dataDir);
const db = new Database(new PGliteAdapter(pg), 'local');
await db.migrate();
setDatabase(db);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const request = new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
      const response = await handle(request, { ip: req.socket.remoteAddress });
      const headers = Object.fromEntries(response.headers.entries());
      res.writeHead(response.status, headers);
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    let file = path.normalize(path.join(publicDir, decodeURIComponent(url.pathname)));
    if (!file.startsWith(publicDir)) { res.writeHead(403); res.end(); return; }
    if (url.pathname.endsWith('/')) file = path.join(file, 'index.html');
    if (!existsSync(file)) file = path.join(publicDir, 'index.html');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch (e) {
    console.error(e);
    res.writeHead(500); res.end('Erro');
  }
});

server.listen(port, () => {
  console.log(`\n  Sanquim ERP rodando em http://localhost:${port}`);
  console.log(`  Banco local (PGlite): ${process.env.PGLITE_DIR === 'memory' ? 'memória' : dataDir}\n`);
});
