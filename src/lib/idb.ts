/**
 * Lightweight IndexedDB key/value cache (no external dependency).
 * Used for instant startup from the last synced AppState in live mode.
 */
const DB_NAME = 'myfin-react'
const DB_VERSION = 1
const STORE_NAME = 'kv'

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'))
  }
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
      }
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => {
          db.close()
          dbPromise = null
        }
        resolve(db)
      }
      request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'))
      request.onblocked = () => reject(new Error('IndexedDB blocked'))
    })
  }
  return dbPromise
}

function runTx<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode)
        const request = operation(tx.objectStore(STORE_NAME))
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      })
  )
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  try {
    return (await runTx<T | undefined>('readonly', (store) => store.get(key))) as T | undefined
  } catch {
    return undefined
  }
}

export async function idbSet(key: string, value: unknown): Promise<void> {
  try {
    await runTx('readwrite', (store) => store.put(value, key))
  } catch {
    /* cache is best-effort */
  }
}

export async function idbDelete(key: string): Promise<void> {
  try {
    await runTx('readwrite', (store) => store.delete(key))
  } catch {
    /* ignore */
  }
}

export async function idbClearAll(): Promise<void> {
  try {
    await runTx('readwrite', (store) => store.clear())
  } catch {
    /* ignore */
  }
}
