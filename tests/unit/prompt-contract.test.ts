import { describe, expect, it } from 'vitest';
import {
  buildJobAnalysisContractPrompt,
  buildProfileEnhancementContractPrompt,
  buildResumeGenerationContractPrompt,
  JOB_ASSISTANT_PROMPT_CONTRACT_VERSION
} from '../../src/shared/ai/job-assistant-ai-contract.generated';

describe('versioned Job Assistant prompt contract', () => {
  it('keeps the documented thinking policy in one generated contract', () => {
    const profile = buildProfileEnhancementContractPrompt({ text: '工作事实', moduleId: 'work' });
    const job = buildJobAnalysisContractPrompt({ job: { id: 'job-1' }, profile: {} });
    const resume = buildResumeGenerationContractPrompt({
      bucket: { id: 'bucket-1' },
      jobs: [{ id: 'job-1' }],
      profile: {},
      template: {}
    });

    expect(JOB_ASSISTANT_PROMPT_CONTRACT_VERSION).toBe('2026.07.30.2');
    expect(profile.enableThinking).toBe(false);
    expect(job.enableThinking).toBe(false);
    expect(resume.enableThinking).toBe(true);
    expect(resume.thinkingBudget).toBe(8_192);
  });

  it('keeps binary profile photos out of every text prompt', () => {
    const prompt = buildJobAnalysisContractPrompt({
      job: { id: 'job-1' },
      profile: { name: '候选人', profilePhotoDataUrl: 'data:image/png;base64,binary' }
    });

    expect(prompt.user).toContain('候选人');
    expect(prompt.user).not.toContain('data:image');
  });
});
