import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';

let server;
let baseUrl;

before(async () => {
  server = createApp();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(
  () =>
    new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    }),
);

async function request(method, path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test('GET /health reports ok', async () => {
  const { status, body } = await request('GET', '/health');
  assert.equal(status, 200);
  assert.deepEqual(body, { status: 'ok' });
});

test('POST /tasks creates a task with medium priority by default', async () => {
  const { status, body } = await request('POST', '/tasks', { title: 'Write Day 18 notes' });
  assert.equal(status, 201);
  assert.deepEqual(body, {
    id: 1,
    title: 'Write Day 18 notes',
    priority: 'medium',
    done: false,
  });
});

test('POST /tasks accepts an explicit priority', async () => {
  const { status, body } = await request('POST', '/tasks', {
    title: 'Review MCP config',
    priority: 'high',
  });
  assert.equal(status, 201);
  assert.deepEqual(body, {
    id: 2,
    title: 'Review MCP config',
    priority: 'high',
    done: false,
  });
});

test('GET /tasks lists created tasks', async () => {
  const { status, body } = await request('GET', '/tasks');
  assert.equal(status, 200);
  assert.equal(body.length, 2);
  assert.deepEqual(
    body.map((task) => task.id),
    [1, 2],
  );
});

test('GET /tasks/:id returns a task', async () => {
  const { status, body } = await request('GET', '/tasks/1');
  assert.equal(status, 200);
  assert.equal(body.title, 'Write Day 18 notes');
});

test('PUT /tasks/:id updates allowed fields', async () => {
  const { status, body } = await request('PUT', '/tasks/1', {
    title: 'Write and push Day 18 notes',
    done: true,
  });
  assert.equal(status, 200);
  assert.deepEqual(body, {
    id: 1,
    title: 'Write and push Day 18 notes',
    priority: 'medium',
    done: true,
  });
});

test('GET /tasks/:id returns 404 for an unknown task', async () => {
  const { status, body } = await request('GET', '/tasks/999');
  assert.equal(status, 404);
  assert.deepEqual(body, { error: 'Task not found' });
});

test('PUT /tasks/:id returns 404 for an unknown task', async () => {
  const { status, body } = await request('PUT', '/tasks/999', { done: true });
  assert.equal(status, 404);
  assert.deepEqual(body, { error: 'Task not found' });
});

test('POST /tasks returns 400 for malformed JSON', async () => {
  const response = await fetch(`${baseUrl}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json',
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Invalid JSON body' });
});
