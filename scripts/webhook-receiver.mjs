/**
 * Loopback-only PocketBase webhook receiver.
 *
 * Required environment:
 *   WEBHOOK_SECRET=<at least 32 bytes>
 * Optional:
 *   WEBHOOK_PORT=4322
 */

import { spawn } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number.parseInt(process.env.WEBHOOK_PORT || '4322', 10);
const SECRET = process.env.WEBHOOK_SECRET || '';
const MAX_BODY_BYTES = 256 * 1024;
const ALLOWED_COLLECTIONS = new Set(['posts', 'projects']);
const SAFE_EVENT_VALUE = /^[A-Za-z0-9:_-]{0,80}$/;

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65_535) {
  throw new Error('WEBHOOK_PORT must be a valid TCP port');
}
if (Buffer.byteLength(SECRET) < 32) {
  throw new Error('WEBHOOK_SECRET must contain at least 32 bytes');
}

let building = false;
let lastBuild = 0;

function log(message) {
  console.log(`[webhook ${new Date().toISOString().slice(11, 19)}] ${message}`);
}

function matchesSecret(provided) {
  const expectedBytes = Buffer.from(SECRET);
  const providedBytes = Buffer.from(provided || '');
  return (
    expectedBytes.length === providedBytes.length &&
    timingSafeEqual(expectedBytes, providedBytes)
  );
}

function runBuild() {
  const now = Date.now();
  if (now - lastBuild < 3_000) {
    log('debounced');
    building = false;
    return;
  }
  lastBuild = now;
  log('starting build');
  const child = spawn('npm', ['run', 'build'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  });

  let stdoutLines = 0;
  let stderrTail = '';
  child.stdout.on('data', (data) => {
    stdoutLines += String(data).split('\n').filter(Boolean).length;
  });
  child.stderr.on('data', (data) => {
    stderrTail = `${stderrTail}${String(data)}`.slice(-300);
  });
  child.on('close', (code) => {
    if (code === 0) {
      log(`build success (${stdoutLines} output lines)`);
    } else {
      log(`build failed (exit ${code}; ${stderrTail.length} stderr chars)`);
    }
    building = false;
  });
  child.on('error', () => {
    log('build process failed to start');
    building = false;
  });
}

const server = createServer((request, response) => {
  response.setHeader('Content-Type', 'application/json');
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'POST' }).end(JSON.stringify({ error: 'method_not_allowed' }));
    return;
  }
  if (!matchesSecret(request.headers['x-webhook-secret'])) {
    log('rejected request');
    response.writeHead(403).end(JSON.stringify({ error: 'forbidden' }));
    return;
  }

  let body = '';
  let bodyBytes = 0;
  let rejected = false;
  request.on('data', (chunk) => {
    if (rejected) return;
    bodyBytes += chunk.length;
    if (bodyBytes > MAX_BODY_BYTES) {
      rejected = true;
      response.writeHead(413).end(JSON.stringify({ error: 'body_too_large' }));
      return;
    }
    body += chunk;
  });
  request.on('end', () => {
    if (rejected) return;
    try {
      const payload = JSON.parse(body);
      const collection = payload.collection || payload.collectionName || '';
      const action = payload.action || payload.event || '';
      if (
        typeof collection !== 'string' ||
        typeof action !== 'string' ||
        !SAFE_EVENT_VALUE.test(collection) ||
        !SAFE_EVENT_VALUE.test(action)
      ) {
        response.writeHead(400).end(JSON.stringify({ error: 'invalid_event' }));
        return;
      }
      if (!ALLOWED_COLLECTIONS.has(collection)) {
        response.writeHead(200).end(JSON.stringify({ status: 'skipped' }));
        return;
      }
      if (building) {
        response.writeHead(200).end(JSON.stringify({ status: 'already_building' }));
        return;
      }
      building = true;
      response.writeHead(200).end(JSON.stringify({ status: 'accepted' }));
      setImmediate(runBuild);
    } catch {
      response.writeHead(400).end(JSON.stringify({ error: 'invalid_json' }));
    }
  });
});

server.listen(PORT, '127.0.0.1', () => {
  log(`listening on loopback port ${PORT}`);
});
