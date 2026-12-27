type Name = 'products' | 'queue';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('shop', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('products', { keyPath: 'id' });
      request.result.createObjectStore('queue', { keyPath: 'txn' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function run<T>(name: Name, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode);
    const request = work(tx.objectStore(name));
    tx.oncomplete = () => { db.close(); resolve(request?.result as T); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
  });
}
export const all = <T>(name: Name) => run<T[]>(name, 'readonly', (s) => s.getAll());
export const put = (name: Name, value: object) => run<void>(name, 'readwrite', (s) => { s.put(value); });
export const remove = (name: Name, key: string) => run<void>(name, 'readwrite', (s) => { s.delete(key); });
export const replaceAll = (name: Name, values: object[]) =>
  run<void>(name, 'readwrite', (s) => { s.clear(); values.forEach((v) => s.put(v)); });
