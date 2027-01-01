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

async function rawRequest(method, path, rawBody) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: rawBody,
  });
  return { status: response.status, body: await response.json() };
}

function assertValidationFailed(response, fields) {
  assert.equal(response.status, 400);
  assert.deepEqual(response.body, { error: 'Validation failed', fields });
}

test('POST /tasks rejects a missing title', async () => {
  const response = await request('POST', '/tasks', { priority: 'low' });
  assertValidationFailed(response, { title: 'Title is required' });
});

test('POST /tasks rejects a blank or whitespace-only title', async () => {
  assertValidationFailed(await request('POST', '/tasks', { title: '' }), {
    title: 'Title must not be empty',
  });
  assertValidationFailed(await request('POST', '/tasks', { title: '   \t ' }), {
    title: 'Title must not be empty',
  });
});

test('POST /tasks rejects a non-string title', async () => {
  assertValidationFailed(await request('POST', '/tasks', { title: 42 }), {
    title: 'Title must be a string',
  });
});

test('POST /tasks rejects a title over 100 characters', async () => {
  assertValidationFailed(await request('POST', '/tasks', { title: 'a'.repeat(101) }), {
    title: 'Title must be at most 100 characters',
  });
});

test('POST /tasks accepts a title of exactly 100 characters', async () => {
  const { status, body } = await request('POST', '/tasks', { title: 'b'.repeat(100) });
  assert.equal(status, 201);
  assert.equal(body.title.length, 100);
});

test('POST /tasks trims the title before saving', async () => {
  const { status, body } = await request('POST', '/tasks', { title: '  Padded title  ' });
  assert.equal(status, 201);
  assert.equal(body.title, 'Padded title');
  const stored = await request('GET', `/tasks/${body.id}`);
  assert.equal(stored.body.title, 'Padded title');
});

test('POST /tasks rejects an invalid priority', async () => {
  assertValidationFailed(await request('POST', '/tasks', { title: 'x', priority: 'urgent' }), {
    priority: 'Priority must be one of: low, medium, high',
  });
  assertValidationFailed(await request('POST', '/tasks', { title: 'x', priority: null }), {
    priority: 'Priority must be one of: low, medium, high',
  });
});

test('POST /tasks rejects unknown fields', async () => {
  assertValidationFailed(await request('POST', '/tasks', { title: 'x', color: 'red' }), {
    color: 'Unknown field',
  });
});

test('POST /tasks reports every invalid field at once', async () => {
  assertValidationFailed(await request('POST', '/tasks', { title: 1, priority: 'x', extra: true }), {
    title: 'Title must be a string',
    priority: 'Priority must be one of: low, medium, high',
    extra: 'Unknown field',
  });
});

test('POST /tasks rejects non-object JSON bodies', async () => {
  const message = { body: 'Request body must be a JSON object' };
  for (const raw of ['null', '[]', '["Task"]', '"Task"', '42']) {
    assertValidationFailed(await rawRequest('POST', '/tasks', raw), message);
  }
});

test('POST /tasks with no body reports the missing title', async () => {
  const response = await fetch(`${baseUrl}/tasks`, { method: 'POST' });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: 'Validation failed',
    fields: { title: 'Title is required' },
  });
});

test('PUT /tasks/:id accepts an empty update and leaves the task unchanged', async () => {
  const created = await request('POST', '/tasks', { title: 'Empty update' });
  const { status, body } = await request('PUT', `/tasks/${created.body.id}`, {});
  assert.equal(status, 200);
  assert.deepEqual(body, created.body);
});

test('PUT /tasks/:id rejects a blank, non-string or over-long title', async () => {
  const created = await request('POST', '/tasks', { title: 'Keep me' });
  const path = `/tasks/${created.body.id}`;
  assertValidationFailed(await request('PUT', path, { title: '  ' }), {
    title: 'Title must not be empty',
  });
  assertValidationFailed(await request('PUT', path, { title: false }), {
    title: 'Title must be a string',
  });
  assertValidationFailed(await request('PUT', path, { title: 'c'.repeat(101) }), {
    title: 'Title must be at most 100 characters',
  });
});

test('PUT /tasks/:id trims an accepted title', async () => {
  const created = await request('POST', '/tasks', { title: 'Before' });
  const { status, body } = await request('PUT', `/tasks/${created.body.id}`, {
    title: '  After  ',
  });
  assert.equal(status, 200);
  assert.equal(body.title, 'After');
});

test('PUT /tasks/:id rejects an invalid priority', async () => {
  const created = await request('POST', '/tasks', { title: 'Priority check' });
  assertValidationFailed(
    await request('PUT', `/tasks/${created.body.id}`, { priority: 'critical' }),
    { priority: 'Priority must be one of: low, medium, high' },
  );
});

test('PUT /tasks/:id accepts every valid priority', async () => {
  const created = await request('POST', '/tasks', { title: 'Priority cycle' });
  for (const priority of ['low', 'medium', 'high']) {
    const { status, body } = await request('PUT', `/tasks/${created.body.id}`, { priority });
    assert.equal(status, 200);
    assert.equal(body.priority, priority);
  }
});

test('PUT /tasks/:id rejects a non-boolean done', async () => {
  const created = await request('POST', '/tasks', { title: 'Done check' });
  const path = `/tasks/${created.body.id}`;
  assertValidationFailed(await request('PUT', path, { done: 'yes' }), {
    done: 'Done must be a boolean',
  });
  assertValidationFailed(await request('PUT', path, { done: 1 }), {
    done: 'Done must be a boolean',
  });
});

test('PUT /tasks/:id rejects unknown fields', async () => {
  const created = await request('POST', '/tasks', { title: 'Unknown field check' });
  assertValidationFailed(
    await request('PUT', `/tasks/${created.body.id}`, { id: 999, done: true }),
    { id: 'Unknown field' },
  );
});

test('PUT /tasks/:id rejects non-object JSON bodies', async () => {
  const created = await request('POST', '/tasks', { title: 'Shape check' });
  const message = { body: 'Request body must be a JSON object' };
  for (const raw of ['null', '[]', 'true']) {
    assertValidationFailed(await rawRequest('PUT', `/tasks/${created.body.id}`, raw), message);
  }
});

test('invalid PUT leaves the stored task unchanged', async () => {
  const created = await request('POST', '/tasks', { title: 'Untouched', priority: 'low' });
  const path = `/tasks/${created.body.id}`;
  await request('PUT', path, { title: 'Changed', priority: 'high', done: 'nope' });
  const stored = await request('GET', path);
  assert.deepEqual(stored.body, created.body);
});

test('invalid POST does not create a task', async () => {
  const before = await request('GET', '/tasks');
  await request('POST', '/tasks', { title: '', priority: 'high' });
  const after = await request('GET', '/tasks');
  assert.equal(after.body.length, before.body.length);
});
