const storeName = "preferences";
const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open("sql-studio-workspace", 1);
  request.onupgradeneeded = () => request.result.createObjectStore(storeName);
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
let pending = Promise.resolve();
function write(key: string, value: string | null) {
  pending = pending
    .catch(() => undefined)
    .then(async () => {
      const db = await database;
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        if (value === null) tx.objectStore(storeName).delete(key);
        else tx.objectStore(storeName).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.onerror = () => reject(tx.error);
      });
    });
  void pending.catch(() =>
    window.dispatchEvent(new Event("studio-storage-error")),
  );
}
export function saveLocal(key: string, value: string) {
  write(key, value);
  localStorage.setItem(key, value);
}
export function removeLocal(key: string) {
  write(key, null);
  localStorage.removeItem(key);
}
export async function flushStorage() {
  await pending;
}
export async function hydrateWorkspace() {
  const db = await database;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const cursor = tx.objectStore(storeName).openCursor();
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (row) {
        const key = String(row.key);
        if (key.startsWith("studio.") && localStorage.getItem(key) === null) {
          try {
            localStorage.setItem(key, String(row.value));
          } catch {
            /* IndexedDB retains the value */
          }
        }
        row.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("studio.")) write(key, localStorage.getItem(key));
  }
}
