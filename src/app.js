import http from 'node:http';
import { handleTasks } from './routes/tasks.js';
import { createStore } from './store.js';

export function createApp() {
  const store = createStore();

  return http.createServer((req, res) => {
    handleRequest(store, req, res).catch((error) => {
      console.error(error);
      sendJson(res, 500, { error: 'Internal server error' });
    });
  });
}

async function handleRequest(store, req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && pathname === '/health') {
    return sendJson(res, 200, { status: 'ok' });
  }

  let body = {};
  if (req.method === 'POST' || req.method === 'PUT') {
    try {
      body = await readJson(req);
    } catch (error) {
      return sendJson(res, error.status ?? 400, { error: error.message });
    }
  }

  const result = handleTasks(store, req.method, pathname, body);
  if (!result) return sendJson(res, 404, { error: 'Not found' });
  return sendJson(res, result.status, result.body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      if (raw.trim() === '') return resolve({});
      try {
        return resolve(JSON.parse(raw));
      } catch {
        const error = new Error('Invalid JSON body');
        error.status = 400;
        return reject(error);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}
