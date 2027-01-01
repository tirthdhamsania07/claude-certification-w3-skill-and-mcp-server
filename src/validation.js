// Request body validation for POST /tasks and PUT /tasks/:id.
// Each validator returns either { value } (cleaned data safe to store) or { fields }
// (field name -> message). Nothing is stored when fields are returned.

const PRIORITIES = ['low', 'medium', 'high'];
const MAX_TITLE_LENGTH = 100;

export function validateCreate(body) {
  return validate(body, { allowed: ['title', 'priority'], requireTitle: true });
}

export function validateUpdate(body) {
  return validate(body, { allowed: ['title', 'priority', 'done'], requireTitle: false });
}

function validate(body, { allowed, requireTitle }) {
  if (!isPlainObject(body)) {
    return { fields: { body: 'must be a JSON object' } };
  }

  const errors = new Map();
  const value = {};

  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) errors.set(key, 'unknown field');
  }

  if (Object.hasOwn(body, 'title')) {
    const result = validateTitle(body.title);
    if (result.error) errors.set('title', result.error);
    else value.title = result.value;
  } else if (requireTitle) {
    errors.set('title', 'is required');
  }

  if (allowed.includes('priority') && Object.hasOwn(body, 'priority')) {
    if (PRIORITIES.includes(body.priority)) value.priority = body.priority;
    else errors.set('priority', `must be one of: ${PRIORITIES.join(', ')}`);
  }

  if (allowed.includes('done') && Object.hasOwn(body, 'done')) {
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
