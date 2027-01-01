// In-memory task store. One store is created per app instance.
export function createStore() {
  let nextId = 1;
  const tasks = new Map();

  return {
    list() {
      return [...tasks.values()];
    },

    get(id) {
      return tasks.get(id);
    },

    create({ title, priority = 'medium' }) {
      const task = { id: nextId++, title, priority, done: false };
      tasks.set(task.id, task);
      return task;
    },

    update(id, changes) {
      const task = tasks.get(id);
      if (!task) return undefined;
      const updated = { ...task, ...changes };
      tasks.set(id, updated);
      return updated;
    },
  };
}
