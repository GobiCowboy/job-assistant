import type { Job, ParsedRecord } from '../shared/models/job';

export function mergeParsedRecord(existingJob: Job | null, _record: ParsedRecord): Job | null {
  return existingJob;
}

