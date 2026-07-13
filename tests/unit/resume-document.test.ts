import { describe, expect, it } from 'vitest';
import { applyResumeDocumentToDraft, createResumeDocumentFromDraft } from '../../src/resume/document';
import type { ResumeDraft } from '../../src/shared/models/job';

describe('resume document conversion', () => {
  it('creates an editable rich-text document from a generated draft', () => {
    const draft = createDraft();
    const document = createResumeDocumentFromDraft(draft, 'orbit-color-4', '2026-07-13T12:00:00.000Z');

    expect(document.bucketId).toBe('bucket-product');
    expect(document.sourceDraftId).toBe('draft-1');
    expect(document.content.type).toBe('doc');
    expect(document.content.content?.some((node) => node.type === 'heading')).toBe(true);
  });

  it('maps edited rich text back to template-ready resume sections', () => {
    const draft = createDraft();
    const document = createResumeDocumentFromDraft(draft, 'orbit-color-4', '2026-07-13T12:00:00.000Z');
    document.content = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '个人总结' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '修改后的产品设计总结。' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '专业技能' }] },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Figma' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '用户研究' }] }] }
          ]
        }
      ]
    };

    const updated = applyResumeDocumentToDraft(document, draft);

    expect(updated.summary).toBe('修改后的产品设计总结。');
    expect(updated.sections?.[0]).toMatchObject({ title: '个人总结', kind: 'paragraph' });
    expect(updated.sections?.[1]).toMatchObject({ title: '专业技能', kind: 'list', bullets: ['Figma', '用户研究'] });
  });
});

function createDraft(): ResumeDraft {
  return {
    id: 'draft-1',
    profileId: 'default-profile',
    bucketId: 'bucket-product',
    title: '产品设计简历',
    sections: [
      { title: '个人总结', kind: 'paragraph', content: '原始总结。' },
      { title: '专业技能', kind: 'list', bullets: ['Figma', '设计系统'] }
    ],
    summary: '原始总结。',
    skillGroups: [{ category: '设计', items: ['Figma', '设计系统'] }],
    workExperiences: [],
    projectExperiences: [],
    educationExperiences: [],
    targetJobs: ['高级产品设计师'],
    keywords: ['Figma'],
    generatedAt: '2026-07-13T11:00:00.000Z',
    provider: 'DeepSeek',
    model: 'deepseek-chat',
    promptVersion: 'resume-v1'
  };
}
