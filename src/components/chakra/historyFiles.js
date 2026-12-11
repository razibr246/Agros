// Browser side of Chakra's saved chats: download a file, share it (phone share sheet: Google Drive, Files, WhatsApp…),
// save it into a folder the person picks (Chrome/Edge on a computer; picking the Google Drive for desktop folder puts
// it in Google Drive), keep saving there after each answer while the browser still allows it, and read a file back.
// The file contents come from engine/chatThreads.js. No server and no account: the chats stay with the person.

const DB = 'agros-chakra', STORE = 'handles', KEY = 'history-folder';

function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { resolve(null); return; }
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => { resolve(req?.result ?? null); open.result.close(); };
      tx.onerror = () => { reject(tx.error); open.result.close(); };
    };
  });
}

export function downloadText(name, text, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const canShareFiles = () => typeof navigator !== 'undefined' && !!navigator.canShare
  && (() => { try { return navigator.canShare({ files: [new File(['x'], 'x.csv', { type: 'text/csv' })] }); } catch { return false; } })();

/** Phone share sheet with the files attached (save to Google Drive, Files, send by WhatsApp…). */
export async function shareFiles(files) {
  const list = files.map((f) => new File([f.text], f.name, { type: f.type }));
  await navigator.share({ files: list, title: 'Chakra chats' });
}

export const canPickFolder = () => typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';

/** Asks for a folder, remembers it in this browser, and writes the files there. Returns the folder's name. */
export async function chooseFolderAndSave(files) {
  const dir = await window.showDirectoryPicker({ id: 'agros-chakra', mode: 'readwrite' });
  await idb('readwrite', (s) => s.put(dir, KEY)).catch(() => null);
  await writeAll(dir, files);
  return dir.name;
}

/** The remembered folder's name, or null. */
export async function rememberedFolder() {
  try { const dir = await idb('readonly', (s) => s.get(KEY)); return dir?.name ?? null; } catch { return null; }
}
export async function forgetFolder() { await idb('readwrite', (s) => s.delete(KEY)).catch(() => null); }

/**
 * Saves into the remembered folder without asking: only when the browser still holds write permission (it may drop it
 * after a restart). Returns true if written. `ask` = may show the permission prompt (only from a tap).
 */
export async function saveToRememberedFolder(files, { ask = false } = {}) {
  let dir; try { dir = await idb('readonly', (s) => s.get(KEY)); } catch { return false; }
  if (!dir?.queryPermission) return false;
  let p = await dir.queryPermission({ mode: 'readwrite' });
  if (p !== 'granted' && ask) p = await dir.requestPermission({ mode: 'readwrite' });
  if (p !== 'granted') return false;
  await writeAll(dir, files);
  return true;
}

async function writeAll(dir, files) {
  for (const f of files) {
    const h = await dir.getFileHandle(f.name, { create: true });
    const w = await h.createWritable();
    await w.write(new Blob([f.text], { type: f.type }));
    await w.close();
  }
}

/** Opens the file picker and returns the chosen file's text (JSON or CSV export). */
export function pickTextFile() {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,.csv,application/json,text/csv' });
    input.onchange = async () => { const f = input.files?.[0]; resolve(f ? await f.text() : null); };
    input.click();
  });
}
