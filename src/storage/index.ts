import type { Job, ParsedRecord, RawCapture, RuntimeStats } from '../shared/models/job';
import { createJobId } from '../shared/utils/jobs';
import { mergeParsedRecord } from '../merge';

const DB_NAME = 'job-collector';
const DB_VERSION = 1;
const RAW_CAPTURE_STORE = 'rawCaptures';
const PARSED_RECORD_STORE = 'parsedRecords';
const JOB_STORE = 'jobs';
const SETTINGS_STORE = 'settings';

function promisifyRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function promisifyTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export interface RuntimeStorage {
  initialize(): Promise<void>;
  saveRawCapture(rawCapture: RawCapture): Promise<void>;
  saveParsedRecords(records: ParsedRecord[]): Promise<void>;
  upsertJobs(records: ParsedRecord[]): Promise<void>;
  getRuntimeStats(): Promise<RuntimeStats>;
  getJobs(): Promise<Job[]>;
  clearAll(): Promise<void>;
}

class IndexedDbRuntimeStorage implements RuntimeStorage {
  private dbPromise: Promise<IDBDatabase> | null = null;

  async initialize(): Promise<void> {
    await this.getDb();
  }

  async saveRawCapture(rawCapture: RawCapture): Promise<void> {
    const db = await this.getDb();
    const transaction = db.transaction(RAW_CAPTURE_STORE, 'readwrite');
    transaction.objectStore(RAW_CAPTURE_STORE).put(rawCapture);
    await promisifyTransaction(transaction);
  }

  async saveParsedRecords(records: ParsedRecord[]): Promise<void> {
    if (records.length === 0) {
      return;
    }

    const db = await this.getDb();
    const transaction = db.transaction(PARSED_RECORD_STORE, 'readwrite');
    const store = transaction.objectStore(PARSED_RECORD_STORE);

    for (const record of records) {
      store.put(record);
    }

    await promisifyTransaction(transaction);
  }

  async upsertJobs(records: ParsedRecord[]): Promise<void> {
    if (records.length === 0) {
      return;
    }

    for (const record of records) {
      const jobId = createJobId(record.platform, record.platformJobId);
      const existingJob = await this.getJobById(jobId);
      const mergedJob = mergeParsedRecord(existingJob ?? null, record);

      if (mergedJob) {
        await this.putJob(mergedJob);
      }
    }
  }

  async getRuntimeStats(): Promise<RuntimeStats> {
    const db = await this.getDb();
    const transaction = db.transaction(JOB_STORE, 'readonly');
    const store = transaction.objectStore(JOB_STORE);
    const jobs = await promisifyRequest<Job[]>(store.getAll());

    return {
      totalJobs: jobs.length,
      detailJobs: jobs.filter((job) => job.detailCaptured).length,
      missingDetails: jobs.filter((job) => !job.detailCaptured).length
    };
  }

  async getJobs(): Promise<Job[]> {
    const db = await this.getDb();
    const transaction = db.transaction(JOB_STORE, 'readonly');
    const store = transaction.objectStore(JOB_STORE);
    const jobs = await promisifyRequest<Job[]>(store.getAll());

    return jobs.sort((left, right) => right.lastUpdatedAt.localeCompare(left.lastUpdatedAt));
  }

  async clearAll(): Promise<void> {
    const db = await this.getDb();
    const transaction = db.transaction(
      [RAW_CAPTURE_STORE, PARSED_RECORD_STORE, JOB_STORE, SETTINGS_STORE],
      'readwrite'
    );

    transaction.objectStore(RAW_CAPTURE_STORE).clear();
    transaction.objectStore(PARSED_RECORD_STORE).clear();
    transaction.objectStore(JOB_STORE).clear();
    transaction.objectStore(SETTINGS_STORE).clear();

    await promisifyTransaction(transaction);
  }

  private async getDb(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = () => {
          const db = request.result;

          if (!db.objectStoreNames.contains(RAW_CAPTURE_STORE)) {
            const rawCaptureStore = db.createObjectStore(RAW_CAPTURE_STORE, { keyPath: 'id' });
            rawCaptureStore.createIndex('platform', 'platform', { unique: false });
            rawCaptureStore.createIndex('capturedAt', 'capturedAt', { unique: false });
          }

          if (!db.objectStoreNames.contains(PARSED_RECORD_STORE)) {
            const parsedRecordStore = db.createObjectStore(PARSED_RECORD_STORE, { keyPath: 'id' });
            parsedRecordStore.createIndex('platform', 'platform', { unique: false });
            parsedRecordStore.createIndex('platformJobId', 'platformJobId', { unique: false });
            parsedRecordStore.createIndex('type', 'type', { unique: false });
          }

          if (!db.objectStoreNames.contains(JOB_STORE)) {
            const jobStore = db.createObjectStore(JOB_STORE, { keyPath: 'id' });
            jobStore.createIndex('platform', 'platform', { unique: false });
            jobStore.createIndex('platformJobId', ['platform', 'platformJobId'], { unique: true });
            jobStore.createIndex('detailCaptured', 'detailCaptured', { unique: false });
            jobStore.createIndex('lastUpdatedAt', 'lastUpdatedAt', { unique: false });
          }

          if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
            db.createObjectStore(SETTINGS_STORE, { keyPath: 'key' });
          }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }

    return this.dbPromise;
  }

  private async getJobById(jobId: string): Promise<Job | undefined> {
    const db = await this.getDb();
    const transaction = db.transaction(JOB_STORE, 'readonly');
    const store = transaction.objectStore(JOB_STORE);
    return promisifyRequest<Job | undefined>(store.get(jobId));
  }

  private async putJob(job: Job): Promise<void> {
    const db = await this.getDb();
    const transaction = db.transaction(JOB_STORE, 'readwrite');
    transaction.objectStore(JOB_STORE).put(job);
    await promisifyTransaction(transaction);
  }
}

export function createRuntimeStorage(): RuntimeStorage {
  return new IndexedDbRuntimeStorage();
}
