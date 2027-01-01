import { validateCreate, validateUpdate } from '../validation.js';

// Task routes. Requests arrive already parsed as JSON.
export function handleTasks(store, method, pathname, body) {
  if (pathname === '/tasks' && method === 'GET') {
    return reply(200, store.list());
  }

  if (pathname === '/tasks' && method === 'POST') {
    const { value, fields } = validateCreate(body);
    if (fields) return invalid(fields);
    const task = store.create({ ...value, priority: value.priority ?? 'medium' });
    return reply(201, task);
  }

  const match = pathname.match(/^\/tasks\/(\d+)$/);
  if (!match) return null;
  const id = Number(match[1]);

  if (method === 'GET') {
    const task = store.get(id);
    return task ? reply(200, task) : reply(404, { error: 'Task not found' });
  }

  if (method === 'PUT') {
    if (!store.get(id)) return reply(404, { error: 'Task not found' });

    const { value, fields } = validateUpdate(body);
    if (fields) return invalid(fields);
    return reply(200, store.update(id, value));
  }

  return reply(405, { error: 'Method not allowed' });
}

function reply(status, body) {
  return { status, body };
}

function invalid(fields) {
  return reply(400, { error: 'Validation failed', fields });
}
