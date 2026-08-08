import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CandidateProfile } from '../../src/shared/models/job';
import { AiOperationOverlayProvider } from '../../src/workbench/components/AiOperationOverlay';
import { ProfilePage } from '../../src/workbench/pages/ProfilePage';

describe('profile experience editor', () => {
  it('renders all project content in one freeform field', () => {
    const profile: CandidateProfile = {
      id: 'profile-1',
      targetRoles: [],
      targetCities: [],
      remotePreference: 'any',
      skills: [],
      strengths: [],
      workExperiences: [],
      projectExperiences: [
        '实验室排单系统｜2025.05—2025.10｜产品负责人\n梳理需求并设计状态机',
        '独立软件项目集｜2025—至今｜独立开发者\n完成多个小程序的开发和交付'
      ],
      educationExperiences: [],
      avoidKeywords: [],
      resumeSummary: '',
      createdAt: '2026-07-30T00:00:00.000Z',
      updatedAt: '2026-07-30T00:00:00.000Z'
    };

    const html = renderToStaticMarkup(
      <AiOperationOverlayProvider>
        <ProfilePage profile={profile} onSaved={() => undefined} onNotify={() => undefined} />
      </AiOperationOverlayProvider>
    );

    expect(html).toContain('完整项目经历');
    expect(html).toContain('实验室排单系统');
    expect(html).toContain('独立软件项目集');
    expect(html).not.toContain('项目名称');
    expect(html).not.toContain('项目时间');
    expect(html).not.toContain('担任角色');
    expect(html).not.toContain('新增项目');
  });

  it('keeps save as the only primary profile action and shows the saved state', () => {
    const profile: CandidateProfile = {
      id: 'profile-1',
      targetRoles: [],
      targetCities: [],
      remotePreference: 'any',
      skills: [],
      strengths: [],
      workExperiences: [],
      projectExperiences: [],
      educationExperiences: [],
      avoidKeywords: [],
      resumeSummary: '',
      createdAt: '2026-07-30T00:00:00.000Z',
      updatedAt: '2026-07-30T00:00:00.000Z'
    };

    const html = renderToStaticMarkup(
      <AiOperationOverlayProvider>
        <ProfilePage profile={profile} onSaved={() => undefined} onNotify={() => undefined} />
      </AiOperationOverlayProvider>
    );

    expect(html).toContain('当前画像已保存');
    expect(html).toContain('AI 润色只生成预览');
    expect(html.match(/class="button button-primary"/g)).toHaveLength(1);
  });
});
