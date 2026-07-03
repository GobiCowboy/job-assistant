import { describe, expect, it } from 'vitest';
import detailFixture from '../fixtures/zhilian-position-detail.json';
import { detectZhilianCaptureKind, matchesZhilianUrl, parseZhilianCapture } from '../../src/adapters/zhilian';
import type { RawCapture } from '../../src/shared/models/job';

describe('detectZhilianCaptureKind', () => {
  it('detects list and detail URLs', () => {
    expect(
      detectZhilianCaptureKind('https://fe-api.zhaopin.com/c/i/search/positions?a=1')
    ).toBe('job_list');
    expect(
      detectZhilianCaptureKind('https://fe-api.zhaopin.com/c/i/jobs/position-detail-new?a=1')
    ).toBe('job_detail');
  });

  it('infers a list payload from real search-family URLs', () => {
    expect(
      detectZhilianCaptureKind('https://fe-api.zhaopin.com/c/i/search/base/data?a=1', {
        data: {
          positions: [
            {
              positionNumber: 'CC123',
              positionName: 'AI产品经理'
            }
          ]
        }
      })
    ).toBe('job_list');
  });
});

describe('matchesZhilianUrl', () => {
  it('keeps search-family URLs as capture candidates', () => {
    expect(matchesZhilianUrl('https://fe-api.zhaopin.com/c/i/search/base/data?a=1')).toBe(true);
    expect(matchesZhilianUrl('https://fe-api.zhaopin.com/c/i/city-page/user-city?a=1')).toBe(false);
  });
});

describe('parseZhilianCapture', () => {
  it('parses position detail payload into a parsed record', () => {
    const capture: RawCapture = {
      id: 'raw-1',
      platform: 'zhilian',
      url: 'https://fe-api.zhaopin.com/c/i/jobs/position-detail-new?number=CCL1482503800J40845196507',
      method: 'GET',
      responseType: 'json',
      responseBody: JSON.stringify(detailFixture),
      capturedAt: '2026-07-03T00:00:00.000Z',
      source: 'fetch'
    };

    const records = parseZhilianCapture(capture);

    expect(records).toHaveLength(1);
    expect(records[0]?.platformJobId).toBe('CCL1482503800J40845196507');

    expect(records[0]?.payload).toMatchObject({
      title: '居家办公商品采集',
      company: '贵州鼎联数据有限公司',
      industry: '人工智能',
      companySize: '20-99人',
      salary: '80-160元',
      city: '太原',
      district: '小店区',
      education: '不限',
      experience: '不限',
      employmentType: '兼职/临时',
      jobType: '业务运营',
      recruitNumber: 16,
      skills: ['图像标注']
    });
  });

  it('parses list payloads from search-family URLs using body heuristics', () => {
    const capture: RawCapture = {
      id: 'raw-2',
      platform: 'zhilian',
      url: 'https://fe-api.zhaopin.com/c/i/search/base/data?kw=ai',
      method: 'GET',
      responseType: 'json',
      responseBody: JSON.stringify({
        data: {
          positions: [
            {
              positionNumber: 'CC123',
              companyNumber: 'COMPANY-1',
              positionName: 'AI产品经理',
              companyName: '示例科技',
              salary60: '20K-30K',
              positionWorkCity: '上海',
              positionCityDistrict: '徐汇区',
              education: '本科',
              positionWorkingExp: '3-5年',
              workType: '全职',
              welfareLabel: ['五险一金'],
              positionPublishTime: '2026-07-03 10:00:00',
              positionUrl: 'https://jobs.example.com/CC123'
            }
          ]
        }
      }),
      capturedAt: '2026-07-03T00:00:00.000Z',
      source: 'xhr'
    };

    const records = parseZhilianCapture(capture);

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      platformJobId: 'CC123',
      type: 'job_summary',
      payload: {
        title: 'AI产品经理',
        company: '示例科技',
        salary: '20K-30K',
        city: '上海',
        district: '徐汇区',
        education: '本科',
        experience: '3-5年',
        employmentType: '全职',
        welfare: ['五险一金'],
        url: 'https://jobs.example.com/CC123'
      }
    });
  });
});
