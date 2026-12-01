/**
 * IndexedDB persistence for offline / deferred upload jobs (desktop + Android).
 * Stores file paths (desktop picker / Android share cache) or File blobs (WebView picker).
 * No Telegram logic.
 */

export type PersistedUploadJob = {
  id: string;
  accountId: string;
  name: string;
  storedName: string;
  size: number;
  filePath?: string;
  folderId: number | null;
  createdAt: number;
};

const DB_NAME = "tgdrive-desktop-uploads";
const DB_VERSION = 1;

/** IndexedDB is used on desktop WebView and Tauri Android WebView. */
export function isUploadQueueDbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}
const STORE_JOBS = "jobs";
const STORE_BLOBS = "blobs";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_JOBS)) {
        const jobs = db.createObjectStore(STORE_JOBS, { keyPath: "id" });
        jobs.createIndex("accountId", "accountId", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: "id" });
      }
    };
  });
  return dbPromise;
}

function tx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T> | void
): Promise<T | void> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, mode);
        const store = transaction.objectStore(storeName);
        const result = fn(store);
        transaction.oncomplete = () => {
          if (result instanceof IDBRequest) {
            resolve(result.result as T);
          } else {
            resolve(undefined);
          }
        };
        transaction.onerror = () => reject(transaction.error);
        if (result instanceof IDBRequest) {
          result.onerror = () => reject(result.error);
        }
      })
  );
}

export async function listPersistedJobs(accountId: string): Promise<PersistedUploadJob[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_JOBS, "readonly");
    const store = transaction.objectStore(STORE_JOBS);
    const index = store.index("accountId");
    const req = index.getAll(accountId);
    req.onsuccess = () => resolve((req.result as PersistedUploadJob[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function getPersistedBlob(jobId: string): Promise<Blob | undefined> {
  const row = await tx<{ id: string; blob: Blob }>(STORE_BLOBS, "readonly", (store) =>
    store.get(jobId)
  );
  return row?.blob;
}

export async function upsertPersistedJob(
  job: PersistedUploadJob,
  file?: File
): Promise<void> {
  await tx(STORE_JOBS, "readwrite", (store) => {
    store.put(job);
  });
  if (file) {
    await tx(STORE_BLOBS, "readwrite", (store) => {
      store.put({ id: job.id, blob: file });
    });
  }
}

export async function deletePersistedJob(jobId: string): Promise<void> {
  await tx(STORE_JOBS, "readwrite", (store) => {
    store.delete(jobId);
  });
  await tx(STORE_BLOBS, "readwrite", (store) => {
    store.delete(jobId);
  });
}

/** Replace all pending jobs for an account (used after queue sync). */
export async function syncPersistedPending(
  accountId: string,
  jobs: PersistedUploadJob[],
  filesById: Map<string, File>
): Promise<void> {
  const existing = await listPersistedJobs(accountId);
  const keep = new Set(jobs.map((j) => j.id));

  for (const row of existing) {
    if (!keep.has(row.id)) {
      await deletePersistedJob(row.id);
    }
  }

  for (const job of jobs) {
    const file = filesById.get(job.id);
    await upsertPersistedJob(job, file);
  }
}

export function toPersistedJob(
  accountId: string,
  item: {
    id: string;
    name: string;
    storedName: string;
    size: number;
    filePath?: string;
    folderId: number | null;
  }
): PersistedUploadJob {
  return {
    id: item.id,
    accountId,
    name: item.name,
    storedName: item.storedName,
    size: item.size,
    filePath: item.filePath,
    folderId: item.folderId,
    createdAt: Date.now(),
  };
}
