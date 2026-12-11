/**
 * Saved games: a small key-value store in IndexedDB. Where IndexedDB can't
 * be opened (private windows in some browsers, tests) it falls back to
 * localStorage, then to memory, so callers never have to care.
 */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

const DB_NAME = "airport24h";
const STORE = "saves";

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function indexedDbStore(factory: IDBFactory): KeyValueStore {
  let db: Promise<IDBDatabase> | null = null;
  const open = () => {
    db ??= new Promise((resolve, reject) => {
      const r = factory.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new Error("IndexedDB blocked"));
    });
    return db;
  };
  const tx = async (mode: IDBTransactionMode) => (await open()).transaction(STORE, mode).objectStore(STORE);
  return {
    get: async <T>(key: string) => (await request((await tx("readonly")).get(key))) as T | undefined,
    set: async (key, value) => {
      await request((await tx("readwrite")).put(value, key));
    },
    delete: async (key) => {
      await request((await tx("readwrite")).delete(key));
    },
  };
}

function webStorageStore(storage: Storage, prefix = "airport24h."): KeyValueStore {
  return {
    get: async <T>(key: string) => {
      const raw = storage.getItem(prefix + key);
      return raw === null ? undefined : (JSON.parse(raw) as T);
    },
    set: async (key, value) => storage.setItem(prefix + key, JSON.stringify(value)),
    delete: async (key) => storage.removeItem(prefix + key),
  };
}

export function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    get: async <T>(key: string) => {
      const raw = map.get(key);
      return raw === undefined ? undefined : (JSON.parse(raw) as T);
    },
    set: async (key, value) => void map.set(key, JSON.stringify(value)),
    delete: async (key) => void map.delete(key),
  };
}

/** Tries each store in turn until one answers; remembers the one that did. */
function firstWorking(candidates: Array<() => KeyValueStore>): KeyValueStore {
  let chosen: Promise<KeyValueStore> | null = null;
  const pick = () => {
    chosen ??= (async () => {
      for (const make of candidates) {
        try {
          const s = make();
          await s.get("probe");
          return s;
        } catch {
          // Try the next one.
        }
      }
      return memoryStore();
    })();
    return chosen;
  };
  return {
    get: async (key) => (await pick()).get(key),
    set: async (key, value) => (await pick()).set(key, value),
    delete: async (key) => (await pick()).delete(key),
  };
}

let current: KeyValueStore | null = null;

/** The store saves go to. */
export function saves(): KeyValueStore {
  current ??= firstWorking([
    () => indexedDbStore(globalThis.indexedDB),
    () => webStorageStore(globalThis.localStorage),
  ]);
  return current;
}

/** Tests swap the store out. */
export function setSavesForTests(store: KeyValueStore | null): void {
  current = store;
}
