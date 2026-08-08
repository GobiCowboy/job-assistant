import { describe, expect, it } from 'vitest';
import { detectBossCaptureKind, matchesBossUrl, parseBossCapture } from '../../src/adapters/boss';
import type { RawCapture } from '../../src/shared/models/job';

const listUrl = 'https://www.zhipin.com/wapi/zpgeek/search/joblist.json?query=product';
const detailUrl = 'https://www.zhipin.com/wapi/zpgeek/job/card.json?securityId=test';
const detailPageUrl = 'https://www.zhipin.com/job_detail/dom-7.html?lid=test';

describe('BOSS 直聘 adapter', () => {
  it('识别 BOSS 列表和详情接口', () => {
    expect(detectBossCaptureKind(listUrl)).toBe('job_list');
    expect(detectBossCaptureKind(detailUrl)).toBe('job_detail');
    expect(detectBossCaptureKind(detailPageUrl, { kind: 'job_detail', job: { jobName: '页面职位' } })).toBe('job_detail');
    expect(matchesBossUrl('https://www.zhipin.com/wapi/zpgeek/common/config.json')).toBe(false);
  });

  it('解析列表职位，薪资字段原样保留（清理由 merge 层兜底）', () => {
    const records = parseBossCapture(createCapture('boss-list', listUrl, {
      code: 0,
      zpData: {
        jobList: [{
          encryptJobId: 'abc123',
          encryptBrandId: 'brand-1',
          jobName: 'AI 产品经理',
          brandName: '示例科技',
          salaryDesc: '20-30K',
          cityName: '上海',
          areaDistrict: '浦东新区',
          jobDegree: '本科',
          jobExperience: '3-5年',
          jobLabels: ['产品设计', 'AI'],
          welfareList: ['五险一金']
        }]
      }
    }));

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      platform: 'boss',
      platformJobId: 'abc123',
      type: 'job_summary',
      payload: {
        title: 'AI 产品经理',
        company: '示例科技',
        salary: '20-30K',
        city: '上海',
        district: '浦东新区',
        url: 'https://www.zhipin.com/job_detail/abc123.html'
      }
    });
  });

  it('解析详情 payload 时薪资永远是空字符串（不读详情里的薪资）', () => {
    const records = parseBossCapture(createCapture('boss-detail', detailUrl, {
      code: 0,
      zpData: {
        jobCard: {
          encryptJobId: 'detail-9',
          jobName: '高级产品经理',
          brandName: '示例公司',
          brandScaleName: '100-499人',
          brandIndustry: '互联网',
          salaryDesc: '25-40K',
          cityName: '北京',
          jobDegree: '本科',
          jobExperience: '5-10年',
          postDescription: '<p>负责产品规划</p><p>推动项目交付</p>',
          jobLabels: [{ name: '产品规划' }],
          welfareList: [{ name: '弹性工作' }]
        }
      }
    }));

    expect(records).toHaveLength(1);
    expect(records[0]?.payload).toMatchObject({
      title: '高级产品经理',
      companySize: '100-499人',
      industry: '互联网',
      description: '负责产品规划\n推动项目交付',
      salary: '',
      skills: ['产品规划'],
      welfare: ['弹性工作']
    });
  });

  it('解析职位详情页可见内容：salary 永远是空字符串', () => {
    const records = parseBossCapture({
      ...createCapture('boss-dom-detail', detailPageUrl, {
        kind: 'job_detail',
        job: {
          jobName: '页面展示职位',
          brandName: '页面公司',
          salaryDesc: '15-25K',
          cityName: '上海',
          areaDistrict: '徐汇区',
          jobDegree: '本科',
          jobExperience: '3-5年',
          postDescription: '负责产品规划\n推动项目交付',
          jobLabels: ['产品'],
          welfareList: ['五险一金'],
          url: detailPageUrl
        }
      }),
      responseType: 'dom',
      source: 'dom'
    });

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      platformJobId: 'dom-7',
      type: 'job_detail',
      payload: {
        title: '页面展示职位',
        company: '页面公司',
        salary: '',
        description: '负责产品规划\n推动项目交付',
        url: detailPageUrl
      }
    });
  });
});

function createCapture(id: string, url: string, responseBody: unknown): RawCapture {
  return {
    id,
    platform: 'boss',
    url,
    method: 'GET',
    responseType: 'json',
    responseBody: JSON.stringify(responseBody),
    capturedAt: '2026-07-30T00:00:00.000Z',
    source: 'fetch'
  };
}