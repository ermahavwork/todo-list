import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addTodo, toggleTodo, removeTodo, renameTodo, clearCompleted,
  filterTodos, loadTodos, saveTodos, STORAGE_KEY,
} from '../src/todos.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    data,
  };
}

test('addTodo trims the title and appends an active task', () => {
  const todos = addTodo([], '  Купить хлеб  ', 'a');
  assert.deepEqual(todos, [{ id: 'a', title: 'Купить хлеб', completed: false }]);
});

test('addTodo ignores empty and whitespace-only titles', () => {
  const todos = [];
  assert.equal(addTodo(todos, '   ', 'a'), todos);
});

test('toggleTodo flips only the matching task', () => {
  const todos = [
    { id: 'a', title: 'A', completed: false },
    { id: 'b', title: 'B', completed: false },
  ];
  const next = toggleTodo(todos, 'a');
  assert.equal(next[0].completed, true);
  assert.equal(next[1].completed, false);
  assert.equal(toggleTodo(next, 'a')[0].completed, false);
});

test('removeTodo deletes the matching task', () => {
  const todos = [{ id: 'a', title: 'A', completed: false }];
  assert.deepEqual(removeTodo(todos, 'a'), []);
});

test('renameTodo saves a trimmed title and deletes the task when emptied', () => {
  const todos = [{ id: 'a', title: 'A', completed: false }];
  assert.equal(renameTodo(todos, 'a', ' B ')[0].title, 'B');
  assert.deepEqual(renameTodo(todos, 'a', '  '), []);
});

test('clearCompleted keeps only active tasks', () => {
  const todos = [
    { id: 'a', title: 'A', completed: true },
    { id: 'b', title: 'B', completed: false },
  ];
  assert.deepEqual(clearCompleted(todos).map((t) => t.id), ['b']);
});

test('filterTodos returns all, active or completed tasks', () => {
  const todos = [
    { id: 'a', title: 'A', completed: true },
    { id: 'b', title: 'B', completed: false },
  ];
  assert.equal(filterTodos(todos, 'all').length, 2);
  assert.deepEqual(filterTodos(todos, 'active').map((t) => t.id), ['b']);
  assert.deepEqual(filterTodos(todos, 'completed').map((t) => t.id), ['a']);
});

test('saveTodos and loadTodos round-trip through storage', () => {
  const storage = memoryStorage();
  const todos = [{ id: 'a', title: 'A', completed: true }];
  saveTodos(storage, todos);
  assert.deepEqual(loadTodos(storage), todos);
});

test('loadTodos returns an empty list for missing, broken or foreign data', () => {
  assert.deepEqual(loadTodos(memoryStorage()), []);
  assert.deepEqual(loadTodos(memoryStorage({ [STORAGE_KEY]: '{oops' })), []);
  assert.deepEqual(loadTodos(memoryStorage({ [STORAGE_KEY]: '{"a":1}' })), []);
  const mixed = JSON.stringify([{ id: 'a', title: 'A', completed: false }, { foo: 1 }, null]);
  assert.deepEqual(loadTodos(memoryStorage({ [STORAGE_KEY]: mixed })).map((t) => t.id), ['a']);
});
