import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app.js';

// Each test gets its own server so task ids start at 1 and state does not leak.
async function withServer(fn) {
  const server = createApp();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

// `raw` is an already-serialised body string, so tests can send exact JSON text.
async function send(baseUrl, method, path, raw) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: raw,
  });
  return { status: response.status, body: await response.json() };
}

const json = (value) => JSON.stringify(value);

async function expectInvalid(baseUrl, method, path, raw, fields) {
  const { status, body } = await send(baseUrl, method, path, raw);
  assert.equal(status, 400);
  assert.deepEqual(body, { error: 'Validation failed', fields });
}

async function createTask(baseUrl, payload) {
  return send(baseUrl, 'POST', '/tasks', json(payload));
}

async function assertStoredUnchanged(baseUrl, expected) {
  const { body } = await send(baseUrl, 'GET', '/tasks/1');
  assert.deepEqual(body, expected);
}

const ORIGINAL = { id: 1, title: 'Original', priority: 'medium', done: false };

// ---- POST /tasks: rejected input -------------------------------------------

test('POST /tasks rejects a missing title and stores nothing', () =>
  withServer(async (baseUrl) => {
    await expectInvalid(baseUrl, 'POST', '/tasks', json({}), { title: 'is required' });
    const { body } = await send(baseUrl, 'GET', '/tasks');
    assert.deepEqual(body, []);
  }));

test('POST /tasks rejects a non-string title', () =>
  withServer(async (baseUrl) => {
    await expectInvalid(baseUrl, 'POST', '/tasks', json({ title: 42 }), {
      title: 'must be a string',
    });
  }));

test('POST /tasks rejects a whitespace-only title', () =>
  withServer(async (baseUrl) => {
    await expectInvalid(baseUrl, 'POST', '/tasks', json({ title: '   ' }), {
      title: 'must not be empty',
    });
  }));

test('POST /tasks rejects a title made only of tabs and newlines', () =>
  withServer(async (baseUrl) => {
    await expectInvalid(baseUrl, 'POST', '/tasks', json({ title: '\t\n\t' }), {
      title: 'must not be empty',
    });
  }));

test('POST /tasks rejects a title longer than 100 characters', () =>
  withServer(async (baseUrl) => {
    await expectInvalid(baseUrl, 'POST', '/tasks', json({ title: 'a'.repeat(101) }), {
      title: 'must be at most 100 characters',
    });
  }));

test('POST /tasks counts a title in characters, not UTF-16 units', () =>
  withServer(async (baseUrl) => {
    // Each rocket is two UTF-16 units but one character.
    const ok = await createTask(baseUrl, { title: '🚀'.repeat(100) });
    assert.equal(ok.status, 201);

    await expectInvalid(baseUrl, 'POST', '/tasks', json({ title: '🚀'.repeat(101) }), {
      title: 'must be at most 100 characters',
    });
  }));

test('POST /tasks rejects an unknown priority', () =>
  withServer(async (baseUrl) => {
    await expectInvalid(baseUrl, 'POST', '/tasks', json({ title: 'x', priority: 'urgent' }), {
      priority: 'must be one of: low, medium, high',
    });
  }));

test('POST /tasks rejects a null priority instead of defaulting it', () =>
  withServer(async (baseUrl) => {
    await expectInvalid(baseUrl, 'POST', '/tasks', json({ title: 'x', priority: null }), {
      priority: 'must be one of: low, medium, high',
    });
  }));

test('POST /tasks rejects done, which is not allowed on create', () =>
  withServer(async (baseUrl) => {
    await expectInvalid(baseUrl, 'POST', '/tasks', json({ title: 'x', done: false }), {
      done: 'unknown field',
    });
  }));

test('POST /tasks rejects unknown fields', () =>
  withServer(async (baseUrl) => {
    await expectInvalid(baseUrl, 'POST', '/tasks', json({ title: 'x', owner: 'me' }), {
      owner: 'unknown field',
    });
  }));

test('POST /tasks rejects a __proto__ key instead of accepting it silently', () =>
  withServer(async (baseUrl) => {
    const raw = '{"title":"x","__proto__":{"admin":true}}';
    // JSON.parse creates an own "__proto__" key; an object literal would not.
    await expectInvalid(baseUrl, 'POST', '/tasks', raw, JSON.parse('{"__proto__":"unknown field"}'));
  }));

test('POST /tasks reports every invalid field at once', () =>
  withServer(async (baseUrl) => {
    await expectInvalid(
      baseUrl,
      'POST',
      '/tasks',
      json({ priority: 'urgent', owner: 'me' }),
      {
        title: 'is required',
        priority: 'must be one of: low, medium, high',
        owner: 'unknown field',
      },
    );
  }));

// ---- PUT /tasks/:id: rejected input ----------------------------------------

test('PUT /tasks/:id rejects an empty title and leaves the task unchanged', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    await expectInvalid(baseUrl, 'PUT', '/tasks/1', json({ title: '  ' }), {
      title: 'must not be empty',
    });
    await assertStoredUnchanged(baseUrl, ORIGINAL);
  }));

test('PUT /tasks/:id rejects a title longer than 100 characters', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    await expectInvalid(baseUrl, 'PUT', '/tasks/1', json({ title: 'a'.repeat(101) }), {
      title: 'must be at most 100 characters',
    });
    await assertStoredUnchanged(baseUrl, ORIGINAL);
  }));

test('PUT /tasks/:id rejects a non-string title', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    await expectInvalid(baseUrl, 'PUT', '/tasks/1', json({ title: null }), {
      title: 'must be a string',
    });
    await assertStoredUnchanged(baseUrl, ORIGINAL);
  }));

test('PUT /tasks/:id rejects an invalid priority', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    await expectInvalid(baseUrl, 'PUT', '/tasks/1', json({ priority: 'urgent' }), {
      priority: 'must be one of: low, medium, high',
    });
    await assertStoredUnchanged(baseUrl, ORIGINAL);
  }));

test('PUT /tasks/:id rejects a null priority', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    await expectInvalid(baseUrl, 'PUT', '/tasks/1', json({ priority: null }), {
      priority: 'must be one of: low, medium, high',
    });
    await assertStoredUnchanged(baseUrl, ORIGINAL);
  }));

test('PUT /tasks/:id rejects a non-boolean done', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    await expectInvalid(baseUrl, 'PUT', '/tasks/1', json({ done: 'true' }), {
      done: 'must be a boolean',
    });
    await assertStoredUnchanged(baseUrl, ORIGINAL);
  }));

test('PUT /tasks/:id rejects unknown fields', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    await expectInvalid(baseUrl, 'PUT', '/tasks/1', json({ id: 99 }), {
      id: 'unknown field',
    });
    await assertStoredUnchanged(baseUrl, ORIGINAL);
  }));

test('PUT /tasks/:id applies nothing when one field in the body is invalid', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    await expectInvalid(
      baseUrl,
      'PUT',
      '/tasks/1',
      json({ title: 'Changed', done: 'no' }),
      { done: 'must be a boolean' },
    );
    await assertStoredUnchanged(baseUrl, ORIGINAL);
  }));

test('PUT /tasks/:id returns 404 for a missing task even when the body is invalid', () =>
  withServer(async (baseUrl) => {
    const { status, body } = await send(baseUrl, 'PUT', '/tasks/999', json({ done: 'no' }));
    assert.equal(status, 404);
    assert.deepEqual(body, { error: 'Task not found' });
  }));

// ---- Non-object bodies on both endpoints -----------------------------------

for (const [label, raw] of [
  ['null', 'null'],
  ['an array', '[]'],
  ['a string', '"text"'],
  ['a number', '42'],
]) {
  test(`POST /tasks rejects ${label} as the body`, () =>
    withServer(async (baseUrl) => {
      await expectInvalid(baseUrl, 'POST', '/tasks', raw, { body: 'must be a JSON object' });
    }));

  test(`PUT /tasks/:id rejects ${label} as the body`, () =>
    withServer(async (baseUrl) => {
      await createTask(baseUrl, { title: 'Original' });
      await expectInvalid(baseUrl, 'PUT', '/tasks/1', raw, { body: 'must be a JSON object' });
      await assertStoredUnchanged(baseUrl, ORIGINAL);
    }));
}

// ---- Accepted input --------------------------------------------------------

test('POST /tasks trims the title before saving', () =>
  withServer(async (baseUrl) => {
    const { status, body } = await createTask(baseUrl, { title: '  Spaced out  ' });
    assert.equal(status, 201);
    assert.equal(body.title, 'Spaced out');
  }));

test('POST /tasks accepts a title of exactly 100 characters after trimming', () =>
  withServer(async (baseUrl) => {
    const title = 'a'.repeat(100);
    const { status, body } = await createTask(baseUrl, { title: `  ${title}  ` });
    assert.equal(status, 201);
    assert.equal(body.title, title);
  }));

test('POST /tasks accepts each allowed priority', () =>
  withServer(async (baseUrl) => {
    for (const priority of ['low', 'medium', 'high']) {
      const { status, body } = await createTask(baseUrl, { title: 'x', priority });
      assert.equal(status, 201);
      assert.equal(body.priority, priority);
    }
  }));

test('POST /tasks defaults priority to medium when omitted', () =>
  withServer(async (baseUrl) => {
    const { body } = await createTask(baseUrl, { title: 'x' });
    assert.equal(body.priority, 'medium');
  }));

test('PUT /tasks/:id trims the title before saving', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    const { status, body } = await send(baseUrl, 'PUT', '/tasks/1', json({ title: '  New  ' }));
    assert.equal(status, 200);
    assert.equal(body.title, 'New');
  }));

test('PUT /tasks/:id accepts a title of exactly 100 characters after trimming', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    const title = 'a'.repeat(100);
    const { status, body } = await send(baseUrl, 'PUT', '/tasks/1', json({ title: `  ${title}  ` }));
    assert.equal(status, 200);
    assert.equal(body.title, title);
  }));

test('PUT /tasks/:id accepts each allowed priority', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    for (const priority of ['low', 'medium', 'high']) {
      const { status, body } = await send(baseUrl, 'PUT', '/tasks/1', json({ priority }));
      assert.equal(status, 200);
      assert.equal(body.priority, priority);
    }
    const { body } = await send(baseUrl, 'GET', '/tasks/1');
    assert.deepEqual(body, { ...ORIGINAL, priority: 'high' });
  }));

test('PUT /tasks/:id changes only the fields provided', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    const { status, body } = await send(baseUrl, 'PUT', '/tasks/1', json({ priority: 'low' }));
    assert.equal(status, 200);
    assert.deepEqual(body, { id: 1, title: 'Original', priority: 'low', done: false });
  }));

test('PUT /tasks/:id accepts a boolean done', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    const done = await send(baseUrl, 'PUT', '/tasks/1', json({ done: true }));
    assert.equal(done.status, 200);
    assert.equal(done.body.done, true);

    const reopened = await send(baseUrl, 'PUT', '/tasks/1', json({ done: false }));
    assert.equal(reopened.status, 200);
    assert.equal(reopened.body.done, false);
  }));

test('PUT /tasks/:id with an empty object is a valid no-op', () =>
  withServer(async (baseUrl) => {
    await createTask(baseUrl, { title: 'Original' });
    const { status, body } = await send(baseUrl, 'PUT', '/tasks/1', json({}));
    assert.equal(status, 200);
    assert.deepEqual(body, ORIGINAL);
  }));
