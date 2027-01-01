// Request body validation for POST /tasks and PUT /tasks/:id.
// Each validator returns { value } with cleaned data, or { fields } with
// field name -> message. Callers must not store anything when fields is present.

const PRIORITIES = ['low', 'medium', 'high'];
const MAX_TITLE_LENGTH = 100;

export function validateCreate(body) {
  return validate(body, { isCreate: true });
}

export function validateUpdate(body) {
  return validate(body, { isCreate: false });
}

function validate(body, { isCreate }) {
  if (!isPlainObject(body)) {
    return { fields: { body: 'must be a JSON object' } };
  }

  const allowed = isCreate ? ['title', 'priority'] : ['title', 'priority', 'done'];
  // A Map keeps keys such as "__proto__" as ordinary fields instead of changing the object's prototype.
  const errors = new Map();
  const value = {};

  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) errors.set(key, 'unknown field');
  }

  if (!Object.hasOwn(body, 'title')) {
    if (isCreate) errors.set('title', 'is required');
  } else {
    const title = validateTitle(body.title);
    if (title.error) errors.set('title', title.error);
    else value.title = title.value;
  }

  if (Object.hasOwn(body, 'priority')) {
    if (PRIORITIES.includes(body.priority)) value.priority = body.priority;
    else errors.set('priority', `must be one of: ${PRIORITIES.join(', ')}`);
  }

  // "done" is only a valid field on update; on create it is already reported as unknown.
  if (!isCreate && Object.hasOwn(body, 'done')) {
    if (typeof body.done === 'boolean') value.done = body.done;
    else errors.set('done', 'must be a boolean');
  }

  if (errors.size > 0) return { fields: Object.fromEntries(errors) };
  return { value };
}

function validateTitle(title) {
  if (typeof title !== 'string') return { error: 'must be a string' };
  const trimmed = title.trim();
  if (trimmed === '') return { error: 'must not be empty' };
  // Count code points, not UTF-16 units, so an emoji counts as one character.
  if ([...trimmed].length > MAX_TITLE_LENGTH) {
    return { error: `must be at most ${MAX_TITLE_LENGTH} characters` };
  }
  return { value: trimmed };
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
