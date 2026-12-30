#!/usr/bin/env node
/**
 * Single-origin preview server for the built web client and the API.
 *
 *   http://localhost:3000/      -> mobile/dist (Expo web export, SPA fallback)
 *   http://localhost:3000/api/* -> Node API on http://127.0.0.1:4000
 *
 * Run `npm run db:start` and `npm run db:setup` first, then `npm run build:web`
 * and `npm run preview`. The database must be running.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webDist = path.join(root, 'mobile', 'dist');
const indexFile = path.join(webDist, 'index.html');
const previewPort = Number(process.env.PREVIEW_PORT ?? 3000);
const apiPort = Number(process.env.API_PORT ?? 4000);

if (!fs.existsSync(indexFile)) {
  console.error('mobile/dist is missing. Run "npm run build:web" first.');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

function apiAlive() {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: apiPort, path: '/api/health', timeout: 1200 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

let apiProcess = null;

async function ensureApi() {
  if (await apiAlive()) {
    console.log(`[preview] Using API already running on port ${apiPort}`);
    return;
  }

  const entry = path.join(root, 'server', 'dist', 'server', 'src', 'index.js');
  if (!fs.existsSync(entry)) {
    console.error('server/dist is missing. Run "npm --prefix server run build" first.');
    process.exit(1);
  }

  apiProcess = spawn(process.execPath, [entry], {
    cwd: path.join(root, 'server'),
    env: { ...process.env, PORT: String(apiPort) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  apiProcess.stdout.on('data', (chunk) => process.stdout.write(`[api] ${chunk}`));
  apiProcess.stderr.on('data', (chunk) => process.stderr.write(`[api] ${chunk}`));
  apiProcess.on('exit', (code) => {
    if (code && code !== 0) console.error(`[preview] API process exited with code ${code}`);
    apiProcess = null;
  });

  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await apiAlive()) {
      console.log(`[preview] API started on port ${apiPort}`);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  console.error('[preview] API did not become ready. Is PostgreSQL running on DATABASE_URL?');
}

function proxyApi(req, res) {
  const upstream = http.request(
    {
      host: '127.0.0.1',
      port: apiPort,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, host: `127.0.0.1:${apiPort}` },
    },
    (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    },
  );

  upstream.on('error', (error) => {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'The API server is not available.' }));
  });

  req.on('aborted', () => upstream.destroy());
  req.pipe(upstream);
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method not allowed');
    return;
  }

  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = '/';
  }

  const relative = decoded.replace(/^\/+/, '');
  let filePath = path.resolve(webDist, relative);
  if (!filePath.startsWith(webDist + path.sep) && filePath !== webDist) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let stat = null;
  try {
    stat = fs.statSync(filePath);
  } catch {
    stat = null;
  }

  // Missing files without a file extension are client-side routes.
  if (!stat || !stat.isFile()) {
    const looksLikeAsset = path.extname(decoded) !== '';
    if (looksLikeAsset) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    filePath = indexFile;
    stat = fs.statSync(filePath);
  }

  const ext = path.extname(filePath).toLowerCase();
  const isHtml = ext === '.html';
  res.writeHead(200, {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': isHtml ? 'no-cache' : 'public, max-age=3600',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer((req, res) => {
  const rawUrl = req.url ?? '/';
  let pathname = rawUrl.split('?')[0];
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    // Keep the raw pathname when it cannot be decoded.
  }

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    proxyApi(req, res);
    return;
  }
  serveStatic(req, res, pathname);
});

async function main() {
  await ensureApi();
  server.listen(previewPort, '0.0.0.0', () => {
    console.log(`[preview] Spotify Lite web preview: http://localhost:${previewPort}`);
  });
}

function shutdown() {
  server.close();
  if (apiProcess) apiProcess.kill('SIGTERM');
  setTimeout(() => process.exit(0), 400).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', () => {
  if (apiProcess) apiProcess.kill('SIGTERM');
});

main().catch((error) => {
  console.error('[preview] Failed to start:', error);
  process.exit(1);
});
