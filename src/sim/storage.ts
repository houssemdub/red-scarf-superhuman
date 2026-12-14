import { decodeChunkRLE, encodeChunkRLE } from './rle.ts';

const DB_NAME = 'red-scarf-chunks-v1';
const DB_VERSION = 1;
const STORE_NAME = 'chunks';

function chunkKey(seed: number, cx: number, cy: number): string {
  return `${seed}:${cx}:${cy}`;
}

/**
 * Asynchronous IndexedDB chunk persistence storing RLE-compressed Uint8Arrays.
 * Safely no-ops in non-browser environments (Node / Vitest).
 */
export class ChunkStorage {
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  private openDB(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  async load(seed: number, cx: number, cy: number): Promise<Uint32Array | null> {
    const db = await this.openDB();
    if (!db) return null;

    return new Promise<Uint32Array | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(chunkKey(seed, cx, cy));
        req.onsuccess = () => {
          const val = req.result;
          if (val instanceof Uint8Array) {
            resolve(decodeChunkRLE(val));
          } else if (val instanceof ArrayBuffer) {
            resolve(decodeChunkRLE(new Uint8Array(val)));
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async save(seed: number, cx: number, cy: number, cells: Uint32Array): Promise<void> {
    const db = await this.openDB();
    if (!db) return;

    const encoded = encodeChunkRLE(cells);
    return new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(encoded, chunkKey(seed, cx, cy));
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async clearSeed(seed: number): Promise<void> {
    const db = await this.openDB();
    if (!db) return;

    const prefix = `${seed}:`;
    const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`);

    return new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(range);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}
