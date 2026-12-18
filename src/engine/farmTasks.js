// Personal Farm Task & Reminder Engine (pure, offline-first, synced across tabs).
// Inspired by Harvestia's Crop Calendar task reminders.

export function createFarmTask({ title, dueDate, category = 'field' } = {}) {
  const cleanTitle = String(title || '').trim();
  const cleanDate = String(dueDate || '').trim();
  if (!cleanTitle) return { valid: false, reason: 'EMPTY_TITLE' };
  return {
    valid: true,
    task: {
      id: `ft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      dueDate: /^\d{4}-\d{2}-\d{2}$/.test(cleanDate) ? cleanDate : new Date().toISOString().slice(0, 10),
      category,
      done: false,
      createdAt: new Date().toISOString(),
    },
  };
}

export function toggleFarmTask(tasks = [], id) {
  return (Array.isArray(tasks) ? tasks : []).map((t) => (t.id === id ? { ...t, done: !t.done } : t));
}

export function removeFarmTask(tasks = [], id) {
  return (Array.isArray(tasks) ? tasks : []).filter((t) => t.id !== id);
}

export function sortFarmTasks(tasks = []) {
  return [...(Array.isArray(tasks) ? tasks : [])].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return String(a.dueDate || '').localeCompare(String(b.dueDate || ''));
  });
}
