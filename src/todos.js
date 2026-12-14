// Task list logic. Pure functions: every change returns a new array.
export const STORAGE_KEY = 'todo-list.tasks';

export function addTodo(todos, title, id = crypto.randomUUID()) {
  const text = title.trim();
  if (!text) return todos;
  return [...todos, { id, title: text, completed: false }];
}

export function toggleTodo(todos, id) {
  return todos.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t));
}

export function removeTodo(todos, id) {
  return todos.filter((t) => t.id !== id);
}

export function renameTodo(todos, id, title) {
  const text = title.trim();
  if (!text) return removeTodo(todos, id);
  return todos.map((t) => (t.id === id ? { ...t, title: text } : t));
}

export function clearCompleted(todos) {
  return todos.filter((t) => !t.completed);
}

export function filterTodos(todos, filter) {
  if (filter === 'active') return todos.filter((t) => !t.completed);
  if (filter === 'completed') return todos.filter((t) => t.completed);
  return todos;
}

const isTodo = (t) =>
  t && typeof t.id === 'string' && typeof t.title === 'string' && typeof t.completed === 'boolean';

// All pages on one github.io domain share localStorage, so stored data may be broken or foreign.
export function loadTodos(storage) {
  try {
    const data = JSON.parse(storage.getItem(STORAGE_KEY));
    return Array.isArray(data) ? data.filter(isTodo) : [];
  } catch {
    return [];
  }
}

export function saveTodos(storage, todos) {
  storage.setItem(STORAGE_KEY, JSON.stringify(todos));
}
