import test from 'node:test';
import assert from 'node:assert/strict';
import { createFarmTask, toggleFarmTask, removeFarmTask, sortFarmTasks } from './farmTasks.js';

test('farmTasks creates, toggles, sorts, and removes tasks cleanly', () => {
  assert.equal(createFarmTask({ title: '  ' }).valid, false);
  const a = createFarmTask({ title: 'Irrigate north plot', dueDate: '2026-12-22' });
  const b = createFarmTask({ title: 'Scout potato leaves', dueDate: '2026-12-19' });
  assert.equal(a.valid, true);
  assert.equal(b.valid, true);

  let list = sortFarmTasks([a.task, b.task]);
  assert.equal(list[0].id, b.task.id);

  list = sortFarmTasks(toggleFarmTask(list, b.task.id));
  assert.equal(list[0].id, a.task.id);
  assert.equal(list[1].done, true);

  list = removeFarmTask(list, a.task.id);
  assert.equal(list.length, 1);
});
