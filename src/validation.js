// Input validation for POST /tasks and PUT /tasks/:id.
// Each validator returns { ok: true, value } with the cleaned changes,
// or { ok: false, fields } where fields maps field name -> message.

export const PRIORITIES = ['low', 'medium', 'high'];
export const MAX_TITLE_LENGTH = 100;

const CREATE_FIELDS = ['title', 'priority'];
const UPDATE_FIELDS = ['title', 'priority', 'done'];

export function validateCreate(body) {
  const shape = checkObject(body);
  if (shape) return shape;

  const fields = unknownFields(body, CREATE_FIELDS);

  if (!Object.hasOwn(body, 'title')) {
    fields.title = 'Title is required';
  } else {
    const message = titleProblem(body.title);
    if (message) fields.title = message;
  }

  if (Object.hasOwn(body, 'priority') && !isPriority(body.priority)) {
    fields.priority = priorityMessage();
  }

  if (Object.keys(fields).length > 0) return invalid(fields);
  return {
    ok: true,
    value: {
      title: body.title.trim(),
      priority: Object.hasOwn(body, 'priority') ? body.priority : 'medium',
    },
  };
}

export function validateUpdate(body) {
  const shape = checkObject(body);
  if (shape) return shape;

  const fields = unknownFields(body, UPDATE_FIELDS);
  const value = {};

  if (Object.hasOwn(body, 'title')) {
    const message = titleProblem(body.title);
    if (message) fields.title = message;
    else value.title = body.title.trim();
  }

  if (Object.hasOwn(body, 'priority')) {
    if (isPriority(body.priority)) value.priority = body.priority;
    else fields.priority = priorityMessage();
  }

  if (Object.hasOwn(body, 'done')) {
    if (typeof body.done === 'boolean') value.done = body.done;
    else fields.done = 'Done must be a boolean';
  }

  if (Object.keys(fields).length > 0) return invalid(fields);
  return { ok: true, value };
}

function checkObject(body) {
  if (typeof body === 'object' && body !== null && !Array.isArray(body)) return null;
  return invalid({ body: 'Request body must be a JSON object' });
}

function unknownFields(body, allowed) {
  const fields = {};
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) fields[key] = 'Unknown field';
  }
  return fields;
}

function titleProblem(title) {
  if (typeof title !== 'string') return 'Title must be a string';
  const trimmed = title.trim();
  if (trimmed === '') return 'Title must not be empty';
  // Count code points, so an emoji counts as one character.
  if ([...trimmed].length > MAX_TITLE_LENGTH) {
    return `Title must be at most ${MAX_TITLE_LENGTH} characters`;
  }
  return null;
}

function isPriority(value) {
  return typeof value === 'string' && PRIORITIES.includes(value);
}

function priorityMessage() {
  return `Priority must be one of: ${PRIORITIES.join(', ')}`;
}

function invalid(fields) {
  return { ok: false, fields };
}
