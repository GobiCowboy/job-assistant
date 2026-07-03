import { describe, expect, it } from 'vitest';
import { mergeParsedRecord } from '../../src/merge';
import type { ParsedRecord } from '../../src/shared/models/job';

describe('mergeParsedRecord', () => {
  it('creates a new job from detail record and marks it as captured', () => {
    const record: ParsedRecord = {
      id: 'parsed-1',
      platform: 'zhilian',
      platformJobId: 'job-1',
      type: 'job_detail',
      rawCaptureId: 'raw-1',
      parsedAt: '2026-07-03T00:00:00.000Z',
      payload: {
        platform: 'zhilian',
        platformJobId: 'job-1',
        title: '前端工程师',
        company: '某公司',
        salary: '20k-30k',
        city: '北京',
        district: '海淀',
        education: '本科',
        experience: '3-5年',
        employmentType: '全职',
        description: '负责前端开发',
        skills: ['React'],
        welfare: ['六险一金'],
        publishTime: '2026-07-03 10:00:00',
        url: 'https://jobs.example.com/1'
      }
    };

    const job = mergeParsedRecord(null, record);

    expect(job).toMatchObject({
      id: 'zhilian:job-1',
      platformJobId: 'job-1',
      detailCaptured: true,
      title: '前端工程师',
      skills: ['React']
    });
  });
});
