import type {
  CandidateProfileDraft,
  CandidateProfileModulePatch,
  ProfileModuleDefinition,
  ProfileModuleId,
  ProfileModuleProgress
} from '../shared/models/job';

export const PROFILE_MODULES: ProfileModuleDefinition[] = [
  { id: 'personal', label: '个人资料', helper: '结构化填写', aiPolishable: false },
  { id: 'work', label: '工作经历', helper: '可用 AI 润色', aiPolishable: true },
  { id: 'projects', label: '项目经历', helper: '可用 AI 润色', aiPolishable: true },
  { id: 'education', label: '教育经历', helper: '可用 AI 润色', aiPolishable: true },
  { id: 'skills', label: '技能优势', helper: '可用 AI 润色', aiPolishable: true },
  { id: 'summary', label: '个人摘要', helper: '可用 AI 润色', aiPolishable: true }
];

export const PROFILE_ENTRY_SEPARATOR = '\n\n---\n\n';

/** 为仍需保留独立条目的模块（如教育经历）保留内部换行和显式边界。 */
export function serializeProfileEntries(entries: string[] | undefined): string {
  return (entries ?? []).filter((entry) => entry.trim()).join(PROFILE_ENTRY_SEPARATOR);
}

/** 只按用户明确输入的分隔线拆分，不依赖语义猜测边界。 */
export function parseProfileEntries(text: string): string[] {
  if (!text.trim()) return [];
  return text.split(/\n\s*---\s*\n/u).filter((entry) => entry.trim());
}

const MODULE_FIELDS: Record<ProfileModuleId, Array<keyof CandidateProfileDraft>> = {
  personal: [
    'name',
    'profilePhotoDataUrl',
    'age',
    'phone',
    'email',
    'currentCity',
    'targetRoles',
    'targetCities',
    'remotePreference',
    'salaryExpectation'
  ],
  work: ['workExperiences'],
  projects: ['projectExperiences'],
  education: ['educationExperiences'],
  skills: ['skills', 'strengths', 'avoidKeywords'],
  summary: ['resumeSummary']
};

export function getProfileModuleProgress(profile: CandidateProfileDraft): ProfileModuleProgress[] {
  return PROFILE_MODULES.map((module) => calculateModuleProgress(profile, module.id));
}

export function getProfileCompletion(profile: CandidateProfileDraft): {
  completed: number;
  total: number;
  percentage: number;
} {
  const progress = getProfileModuleProgress(profile);
  const completed = progress.filter((item) => item.status === 'completed').length;

  return {
    completed,
    total: progress.length,
    percentage: Math.round((completed / progress.length) * 100)
  };
}

export function getProfileModulePatch(
  profile: CandidateProfileDraft,
  moduleId: ProfileModuleId
): CandidateProfileModulePatch {
  const patch: CandidateProfileModulePatch = {};

  for (const field of MODULE_FIELDS[moduleId]) {
    assignProfileField(patch, field, profile[field]);
  }

  return patch;
}

export function mergeProfileModulePatch(
  profile: CandidateProfileDraft,
  moduleId: ProfileModuleId,
  patch: CandidateProfileModulePatch
): CandidateProfileDraft {
  const next = { ...profile };

  for (const field of MODULE_FIELDS[moduleId]) {
    if (field in patch) {
      assignProfileField(next, field, patch[field]);
    }
  }

  return next;
}

export function serializeProfileModuleForPolish(
  profile: CandidateProfileDraft,
  moduleId: ProfileModuleId,
  freeformText = ''
): string {
  return JSON.stringify(
    {
      moduleId,
      facts: getProfileModulePatch(profile, moduleId),
      additionalFacts: freeformText.trim()
    },
    null,
    2
  );
}

function calculateModuleProgress(profile: CandidateProfileDraft, moduleId: ProfileModuleId): ProfileModuleProgress {
  const requirements = getRequirements(profile, moduleId);
  const completedFields = requirements.filter(Boolean).length;
  const hasAnyContent = MODULE_FIELDS[moduleId].some((field) => hasValue(profile[field], field === 'remotePreference'));

  return {
    id: moduleId,
    status: !hasAnyContent ? 'pending' : completedFields === requirements.length ? 'completed' : 'in_progress',
    completedFields,
    requiredFields: requirements.length
  };
}

function getRequirements(profile: CandidateProfileDraft, moduleId: ProfileModuleId): boolean[] {
  switch (moduleId) {
    case 'personal':
      return [
        hasValue(profile.name),
        hasValue(profile.phone) || hasValue(profile.email),
        hasValue(profile.currentCity),
        hasValue(profile.targetRoles)
      ];
    case 'work':
      return [hasValue(profile.workExperiences)];
    case 'projects':
      return [hasValue(profile.projectExperiences)];
    case 'education':
      return [hasValue(profile.educationExperiences)];
    case 'skills':
      return [hasValue(profile.skills), hasValue(profile.strengths)];
    case 'summary':
      return [hasValue(profile.resumeSummary)];
  }
}

function hasValue(value: unknown, ignoreDefault = false): boolean {
  if (ignoreDefault) {
    return false;
  }

  if (Array.isArray(value)) {
    return value.some((item) => typeof item === 'string' && item.trim().length > 0);
  }

  return typeof value === 'string' && value.trim().length > 0;
}

function assignProfileField(
  target: CandidateProfileModulePatch,
  field: keyof CandidateProfileDraft,
  value: CandidateProfileDraft[keyof CandidateProfileDraft]
): void {
  Object.assign(target, { [field]: value });
}
