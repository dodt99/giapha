/**
 * Kho khóa–giá trị nhỏ trên IndexedDB, dùng để giữ bản gia phả trên máy cho lúc
 * không có mạng. Chỉ có vài khóa nên không cần thư viện.
 */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  /** Ghi nhiều khóa trong cùng một giao dịch: hoặc ghi được hết, hoặc không ghi gì. */
  setMany(entries: Record<string, unknown>): Promise<void>;
  clear(): Promise<void>;
}

const DB_VERSION = 1;
const STORE = 'kv';

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
  });
}

export function openKeyValueStore(name = 'giapha', factory: IDBFactory = indexedDB): KeyValueStore {
  let opening: Promise<IDBDatabase> | undefined;

  function db(): Promise<IDBDatabase> {
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = factory.open(name, DB_VERSION);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => {
        const conn = req.result;
        // Tab khác (bản app mới hơn) cần nâng cấp cơ sở dữ liệu: nhường lại, lần sau mở lại
        conn.onversionchange = () => {
          conn.close();
          opening = undefined;
        };
        resolve(conn);
      };
      req.onerror = () => reject(req.error ?? new Error('Cannot open IndexedDB'));
    });
    // Mở lỗi thì lần gọi sau thử lại từ đầu
    opening.catch(() => (opening = undefined));
    return opening;
  }

  return {
    async get<T>(key: string) {
      const tx = (await db()).transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      await done(tx);
      return req.result as T | undefined;
    },
    async setMany(entries) {
      const tx = (await db()).transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const [key, value] of Object.entries(entries)) store.put(value, key);
      await done(tx);
    },
    async clear() {
      const tx = (await db()).transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      await done(tx);
    },
  };
}
