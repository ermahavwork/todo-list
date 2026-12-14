import {
  addTodo, toggleTodo, removeTodo, renameTodo, clearCompleted,
  filterTodos, loadTodos, saveTodos, STORAGE_KEY,
} from './todos.js';

const form = document.querySelector('.new-task');
const list = document.querySelector('.tasks');
const empty = document.querySelector('.empty');
const summary = document.querySelector('.summary');
const count = document.querySelector('.count');
const clearButton = document.querySelector('.clear');
const error = document.querySelector('.error');

const plural = new Intl.PluralRules('ru');
const TASK_WORDS = { one: 'задача', few: 'задачи', many: 'задач', other: 'задачи' };
const EMPTY_TEXT = {
  all: 'Задач пока нет. Напишите первую в поле выше.',
  active: 'Все задачи выполнены.',
  completed: 'Выполненных задач пока нет.',
};

let todos = loadTodos(localStorage);
let editingId = null;

function currentFilter() {
  const route = location.hash.replace('#/', '');
  return route === 'active' || route === 'completed' ? route : 'all';
}

function update(next) {
  todos = next;
  try {
    saveTodos(localStorage, todos);
    error.hidden = true;
  } catch {
    error.hidden = false;
  }
  render();
}

function taskItem(todo) {
  const li = document.createElement('li');
  li.dataset.id = todo.id;
  li.classList.toggle('done', todo.completed);

  if (todo.id === editingId) {
    const input = document.createElement('input');
    input.className = 'edit';
    input.value = todo.title;
    input.maxLength = 200;
    input.setAttribute('aria-label', 'Текст задачи');
    li.append(input);
    return li;
  }

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'toggle';
  checkbox.checked = todo.completed;
  checkbox.setAttribute('aria-label', todo.title);

  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = todo.title;

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'remove';
  remove.setAttribute('aria-label', `Удалить «${todo.title}»`);
  remove.textContent = '×';

  li.append(checkbox, title, remove);
  return li;
}

function render() {
  const filter = currentFilter();
  const visible = filterTodos(todos, filter);
  list.replaceChildren(...visible.map(taskItem));

  empty.hidden = visible.length > 0;
  empty.textContent = EMPTY_TEXT[todos.length ? filter : 'all'];

  const left = todos.filter((t) => !t.completed).length;
  summary.hidden = todos.length === 0;
  count.textContent = `Осталось ${left} ${TASK_WORDS[plural.select(left)]}`;
  clearButton.hidden = left === todos.length;

  for (const link of summary.querySelectorAll('.filters a')) {
    const selected = link.getAttribute('href') === `#/${filter === 'all' ? '' : filter}`;
    link.toggleAttribute('aria-current', selected);
  }

  const edit = list.querySelector('.edit');
  if (edit) {
    edit.focus();
    edit.setSelectionRange(edit.value.length, edit.value.length);
  }
}

function finishEditing(save) {
  if (editingId === null) return;
  const id = editingId;
  const title = list.querySelector('.edit').value;
  editingId = null;
  if (save) update(renameTodo(todos, id, title));
  else render();
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  update(addTodo(todos, form.elements.task.value));
  form.reset();
});

list.addEventListener('change', (event) => {
  if (!event.target.matches('.toggle')) return;
  update(toggleTodo(todos, event.target.closest('li').dataset.id));
});

list.addEventListener('click', (event) => {
  if (!event.target.matches('.remove')) return;
  update(removeTodo(todos, event.target.closest('li').dataset.id));
});

list.addEventListener('dblclick', (event) => {
  if (!event.target.matches('.title')) return;
  editingId = event.target.closest('li').dataset.id;
  render();
});

list.addEventListener('keydown', (event) => {
  if (!event.target.matches('.edit')) return;
  if (event.key === 'Enter') finishEditing(true);
  if (event.key === 'Escape') finishEditing(false);
});

list.addEventListener('focusout', (event) => {
  if (event.target.matches('.edit')) finishEditing(true);
});

clearButton.addEventListener('click', () => update(clearCompleted(todos)));

window.addEventListener('hashchange', render);

// Keep several open tabs in sync.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  todos = loadTodos(localStorage);
  render();
});

render();
