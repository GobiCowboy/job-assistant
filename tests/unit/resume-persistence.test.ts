import { describe, expect, it } from 'vitest';
import type { ResumeDraft } from '../../src/shared/models/job';
import { upsertResumeDraftRecord } from '../../src/workbench/services/runtime';

describe('resume draft batch persistence', () => {
  it('accumulates every generated bucket instead of replacing previous buckets', () => {
    let drafts: Record<string, ResumeDraft | undefined> = {
      existing: createDraft('existing')
    };

    for (const bucketId of ['bucket-1', 'bucket-2', 'bucket-3', 'bucket-4']) {
      drafts = upsertResumeDraftRecord(drafts, createDraft(bucketId));
    }

    expect(Object.keys(drafts).sort()).toEqual([
      'bucket-1',
      'bucket-2',
      'bucket-3',
      'bucket-4',
      'existing'
    ]);
  });
});

function createDraft(bucketId: string): ResumeDraft {
  return {
    id: `draft-${bucketId}`,
    profileId: 'default-profile',
    bucketId,
    title: bucketId,
    sections: [{ title: '职业简介', kind: 'paragraph', content: '真实 AI 草稿' }],
    summary: '真实 AI 草稿',
    skillGroups: [],
    workExperiences: [],
    projectExperiences: [],
    educationExperiences: [],
    targetJobs: [],
    keywords: [],
    generatedAt: '2026-07-29T00:00:00.000Z',
    provider: 'official',
    model: 'managed',
    promptVersion: 'test'
  };
}
