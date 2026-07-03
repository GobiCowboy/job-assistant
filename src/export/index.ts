import type { Job } from '../shared/models/job';

export function exportJobsAsJson(jobs: Job[]): string {
  return JSON.stringify(jobs, null, 2);
}

