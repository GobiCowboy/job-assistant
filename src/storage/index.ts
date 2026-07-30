import type {
  AnalysisRun,
  AnalysisRuntimeStats,
  AiSettings,
  CandidateProfile,
  Job,
  JobAnalysis,
  ParsedRecord,
  RawCapture,
  RuntimeStats,
  SkillInsight
} from '../shared/models/job';
import { createJobId } from '../shared/utils/jobs';
import { mergeParsedRecord } from '../merge';
import { DEFAULT_PROFILE_ID } from '../analysis';
import { AI_PROVIDER_CONFIG, hasAiProviderConfig, normalizeAiSettings } from '../shared/config/ai';

const DB_NAME = 'job-collector';
const DB_VERSION = 2;
const RAW_CAPTURE_STORE = 'rawCaptures';
const PARSED_RECORD_STORE = 'parsedRecords';
const JOB_STORE = 'jobs';
const SETTINGS_STORE = 'settings';
const CANDIDATE_PROFILE_STORE = 'candidateProfiles';
const JOB_ANALYSIS_STORE = 'jobAnalyses';
const SKILL_INSIGHT_STORE = 'skillInsights';
const ANALYSIS_RUN_STORE = 'analysisRuns';
const AI_SETTINGS_KEY = 'aiSettings';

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
  getJobById(jobId: string): Promise<Job | undefined>;
  getAnalysisStats(): Promise<AnalysisRuntimeStats>;
  getAiSettings(): Promise<AiSettings>;
  saveAiSettings(settings: AiSettings): Promise<void>;
  saveCandidateProfile(profile: CandidateProfile): Promise<void>;
  getCandidateProfile(): Promise<CandidateProfile | null>;
  clearJobAnalyses(profileId: string, jobIds: string[]): Promise<void>;
  saveJobAnalysis(analysis: JobAnalysis): Promise<void>;
  getJobAnalyses(profileId: string): Promise<JobAnalysis[]>;
  getJobAnalysisMap(profileId: string): Promise<Record<string, JobAnalysis | undefined>>;
  saveSkillInsight(insight: SkillInsight): Promise<void>;
  getLatestSkillInsight(profileId: string): Promise<SkillInsight | null>;
  saveAnalysisRun(run: AnalysisRun): Promise<void>;
  getLatestAnalysisRun(profileId: string): Promise<AnalysisRun | null>;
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

  async getJobById(jobId: string): Promise<Job | undefined> {
    const db = await this.getDb();
    const transaction = db.transaction(JOB_STORE, 'readonly');
    const store = transaction.objectStore(JOB_STORE);
    return promisifyRequest<Job | undefined>(store.get(jobId));
  }

  async getAnalysisStats(): Promise<AnalysisRuntimeStats> {
    const [profile, analyses, latestRun, latestSkillInsight, aiSettings] = await Promise.all([
      this.getCandidateProfile(),
      this.getJobAnalyses(DEFAULT_PROFILE_ID),
      this.getLatestAnalysisRun(DEFAULT_PROFILE_ID),
      this.getLatestSkillInsight(DEFAULT_PROFILE_ID),
      this.getAiSettings()
    ]);

    return {
      analyzedJobs: analyses.length,
      applyCount: analyses.filter((analysis) => analysis.recommendation === 'apply').length,
      considerCount: analyses.filter((analysis) => analysis.recommendation === 'consider').length,
      skipCount: analyses.filter((analysis) => analysis.recommendation === 'skip').length,
      providerLabel: aiSettings.providerLabel,
      providerConfigured: hasAiProviderConfig(aiSettings),
      profileConfigured: Boolean(profile && profile.resumeSummary.trim() && profile.targetRoles.length > 0),
      latestRun,
      latestSkillInsight
    };
  }

  async getAiSettings(): Promise<AiSettings> {
    const db = await this.getDb();
    const transaction = db.transaction(SETTINGS_STORE, 'readonly');
    const store = transaction.objectStore(SETTINGS_STORE);
    const record = await promisifyRequest<{ key: string; value: AiSettings } | undefined>(
      store.get(AI_SETTINGS_KEY)
    );

    return normalizeAiSettings(record?.value ?? { ...AI_PROVIDER_CONFIG });
  }

  async saveAiSettings(settings: AiSettings): Promise<void> {
    const db = await this.getDb();
    const transaction = db.transaction(SETTINGS_STORE, 'readwrite');
    transaction.objectStore(SETTINGS_STORE).put({
      key: AI_SETTINGS_KEY,
      value: normalizeAiSettings(settings)
    });
    await promisifyTransaction(transaction);
  }

  async saveCandidateProfile(profile: CandidateProfile): Promise<void> {
    const db = await this.getDb();
    const transaction = db.transaction(CANDIDATE_PROFILE_STORE, 'readwrite');
    transaction.objectStore(CANDIDATE_PROFILE_STORE).put(profile);
    await promisifyTransaction(transaction);
  }

  async getCandidateProfile(): Promise<CandidateProfile | null> {
    const db = await this.getDb();
    const transaction = db.transaction(CANDIDATE_PROFILE_STORE, 'readonly');
    const store = transaction.objectStore(CANDIDATE_PROFILE_STORE);
    const profile = await promisifyRequest<CandidateProfile | undefined>(store.get(DEFAULT_PROFILE_ID));
    return profile ?? null;
  }

  async clearJobAnalyses(profileId: string, jobIds: string[]): Promise<void> {
    if (jobIds.length === 0) {
      return;
    }

    const db = await this.getDb();
    const transaction = db.transaction(JOB_ANALYSIS_STORE, 'readwrite');
    const store = transaction.objectStore(JOB_ANALYSIS_STORE);
    const analyses = await promisifyRequest<JobAnalysis[]>(store.index('profileId').getAll(profileId));

    for (const analysis of analyses) {
      if (jobIds.includes(analysis.jobId)) {
        store.delete(analysis.id);
      }
    }

    await promisifyTransaction(transaction);
  }

  async saveJobAnalysis(analysis: JobAnalysis): Promise<void> {
    const db = await this.getDb();
    const transaction = db.transaction(JOB_ANALYSIS_STORE, 'readwrite');
    transaction.objectStore(JOB_ANALYSIS_STORE).put(analysis);
    await promisifyTransaction(transaction);
  }

  async getJobAnalyses(profileId: string): Promise<JobAnalysis[]> {
    const db = await this.getDb();
    const transaction = db.transaction(JOB_ANALYSIS_STORE, 'readonly');
    const index = transaction.objectStore(JOB_ANALYSIS_STORE).index('profileId');
    const analyses = await promisifyRequest<JobAnalysis[]>(index.getAll(profileId));
    return selectLatestJobAnalyses(analyses);
  }

  async getJobAnalysisMap(profileId: string): Promise<Record<string, JobAnalysis | undefined>> {
    const analyses = await this.getJobAnalyses(profileId);
    return Object.fromEntries(analyses.map((analysis) => [analysis.jobId, analysis]));
  }

  async saveSkillInsight(insight: SkillInsight): Promise<void> {
    const db = await this.getDb();
    const transaction = db.transaction(SKILL_INSIGHT_STORE, 'readwrite');
    transaction.objectStore(SKILL_INSIGHT_STORE).put(insight);
    await promisifyTransaction(transaction);
  }

  async getLatestSkillInsight(profileId: string): Promise<SkillInsight | null> {
    const db = await this.getDb();
    const transaction = db.transaction(SKILL_INSIGHT_STORE, 'readonly');
    const index = transaction.objectStore(SKILL_INSIGHT_STORE).index('profileId');
    const insights = await promisifyRequest<SkillInsight[]>(index.getAll(profileId));

    if (insights.length === 0) {
      return null;
    }

    insights.sort((left, right) => right.generatedAt.localeCompare(left.generatedAt));
    return insights[0] ?? null;
  }

  async saveAnalysisRun(run: AnalysisRun): Promise<void> {
    const db = await this.getDb();
    const transaction = db.transaction(ANALYSIS_RUN_STORE, 'readwrite');
    transaction.objectStore(ANALYSIS_RUN_STORE).put(run);
    await promisifyTransaction(transaction);
  }

  async getLatestAnalysisRun(profileId: string): Promise<AnalysisRun | null> {
    const db = await this.getDb();
    const transaction = db.transaction(ANALYSIS_RUN_STORE, 'readonly');
    const index = transaction.objectStore(ANALYSIS_RUN_STORE).index('profileId');
    const runs = await promisifyRequest<AnalysisRun[]>(index.getAll(profileId));

    if (runs.length === 0) {
      return null;
    }

    runs.sort((left, right) => right.startedAt.localeCompare(left.startedAt));
    return runs[0] ?? null;
  }

  async clearAll(): Promise<void> {
    const db = await this.getDb();
    const transaction = db.transaction(
      [
        RAW_CAPTURE_STORE,
        PARSED_RECORD_STORE,
        JOB_STORE,
        JOB_ANALYSIS_STORE,
        SKILL_INSIGHT_STORE,
        ANALYSIS_RUN_STORE
      ],
      'readwrite'
    );

    transaction.objectStore(RAW_CAPTURE_STORE).clear();
    transaction.objectStore(PARSED_RECORD_STORE).clear();
    transaction.objectStore(JOB_STORE).clear();
    transaction.objectStore(JOB_ANALYSIS_STORE).clear();
    transaction.objectStore(SKILL_INSIGHT_STORE).clear();
    transaction.objectStore(ANALYSIS_RUN_STORE).clear();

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

          if (!db.objectStoreNames.contains(CANDIDATE_PROFILE_STORE)) {
            const profileStore = db.createObjectStore(CANDIDATE_PROFILE_STORE, { keyPath: 'id' });
            profileStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          }

          if (!db.objectStoreNames.contains(JOB_ANALYSIS_STORE)) {
            const analysisStore = db.createObjectStore(JOB_ANALYSIS_STORE, { keyPath: 'id' });
            analysisStore.createIndex('jobId', 'jobId', { unique: false });
            analysisStore.createIndex('profileId', 'profileId', { unique: false });
            analysisStore.createIndex('recommendation', 'recommendation', { unique: false });
            analysisStore.createIndex('scoreOverall', 'scoreOverall', { unique: false });
            analysisStore.createIndex('analyzedAt', 'analyzedAt', { unique: false });
          }

          if (!db.objectStoreNames.contains(SKILL_INSIGHT_STORE)) {
            const skillInsightStore = db.createObjectStore(SKILL_INSIGHT_STORE, { keyPath: 'id' });
            skillInsightStore.createIndex('profileId', 'profileId', { unique: false });
            skillInsightStore.createIndex('generatedAt', 'generatedAt', { unique: false });
          }

          if (!db.objectStoreNames.contains(ANALYSIS_RUN_STORE)) {
            const analysisRunStore = db.createObjectStore(ANALYSIS_RUN_STORE, { keyPath: 'id' });
            analysisRunStore.createIndex('profileId', 'profileId', { unique: false });
            analysisRunStore.createIndex('status', 'status', { unique: false });
            analysisRunStore.createIndex('startedAt', 'startedAt', { unique: false });
          }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }

    return this.dbPromise;
  }
  private async putJob(job: Job): Promise<void> {
    const db = await this.getDb();
    const transaction = db.transaction(JOB_STORE, 'readwrite');
    transaction.objectStore(JOB_STORE).put(job);
    await promisifyTransaction(transaction);
  }
}

/**
 * 历史上同一职位可能同时留下失败占位和真实模型结果。
 * 所有读取入口必须按 jobId 去重并保留最新一条，不能让旧记录覆盖新结果。
 */
export function selectLatestJobAnalyses(analyses: JobAnalysis[]): JobAnalysis[] {
  const latestByJobId = new Map<string, JobAnalysis>();

  for (const analysis of analyses) {
    const current = latestByJobId.get(analysis.jobId);
    if (!current || isNewerAnalysis(analysis, current)) {
      latestByJobId.set(analysis.jobId, analysis);
    }
  }

  return [...latestByJobId.values()]
    .sort((left, right) => right.analyzedAt.localeCompare(left.analyzedAt));
}

function isNewerAnalysis(candidate: JobAnalysis, current: JobAnalysis): boolean {
  const timeComparison = candidate.analyzedAt.localeCompare(current.analyzedAt);
  if (timeComparison !== 0) return timeComparison > 0;
  // 极少数同毫秒写入时，真实模型结果优先于本地失败占位。
  return current.provider === 'demo' && candidate.provider !== 'demo';
}

export function createRuntimeStorage(): RuntimeStorage {
  return new IndexedDbRuntimeStorage();
}

async function clearStoreByIndex<T extends { id: string }>(
  store: IDBObjectStore,
  indexName: string,
  value: string
): Promise<void> {
  const records = await promisifyRequest<T[]>(store.index(indexName).getAll(value));

  for (const record of records) {
    store.delete(record.id);
  }
}
