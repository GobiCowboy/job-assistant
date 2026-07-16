import type { ResumeDraftSection, ResumeDraftSectionItem } from '../shared/models/job';
import type { ResumeViewModel } from './index';

export type ResumeTemplateId =
  | 'orbit-color-4'
  | 'orbit-color-6'
  | 'local-guojin-hongfeng';

type ResumeTemplateLayout = 'orbit' | 'local-hongfeng';

export interface ResumeTemplate {
  id: ResumeTemplateId;
  name: string;
  locale: 'zh-CN';
  hasPhoto: boolean;
  thumbnailDataUrl: string;
  contentGuide: ResumeTemplateContentGuide;
  render: (view: ResumeViewModel) => string;
}

export interface ResumeTemplateContentGuide {
  templateName: string;
  writingStyle: string;
  contentBudget: ResumeTemplateContentBudget;
  sectionPlan: Array<{
    title: string;
    kind: ResumeDraftSection['kind'];
    guidance: string;
  }>;
  exampleDraft: {
    title: string;
    sections: ResumeDraftSection[];
  };
}

export interface ResumeTemplateContentBudget {
  sectionsMax: number;
  sectionTitleMaxChars: number;
  paragraphMaxChars: number;
  listBulletsMax: number;
  experienceItemsMax: number;
  bulletsPerItemMax: number;
  bulletMaxChars: number;
  tagsMax: number;
  tagMaxChars: number;
}

interface TemplateConfig {
  id: ResumeTemplateId;
  name: string;
  source: string;
  hasPhoto: boolean;
  layout: ResumeTemplateLayout;
  accent: string;
  contentGuide: ResumeTemplateContentGuide;
}

const TEMPLATE_CONFIGS: TemplateConfig[] = [
  {
    id: 'orbit-color-4',
    name: 'Orbit 颜色四',
    source: 'xriley/Orbit-Theme orbit-4',
    hasPhoto: true,
    layout: 'orbit',
    accent: '#A15277',
    contentGuide: createOrbitGuide('Orbit 颜色四')
  },
  {
    id: 'orbit-color-6',
    name: 'Orbit 颜色六',
    source: 'xriley/Orbit-Theme orbit-6',
    hasPhoto: true,
    layout: 'orbit',
    accent: '#4B6A78',
    contentGuide: createOrbitGuide('Orbit 颜色六')
  },
  {
    id: 'local-guojin-hongfeng',
    name: '本地弘丰模板',
    source: 'cv-guojin-shanxi-hongfeng-2026-06-24.html',
    hasPhoto: true,
    layout: 'local-hongfeng',
    accent: '#7b2cbf',
    contentGuide: createLocalHongfengGuide()
  }
];

const RESUME_TEMPLATES = Object.fromEntries(
  TEMPLATE_CONFIGS.map((config) => [
    config.id,
    {
      id: config.id,
      name: config.name,
      locale: 'zh-CN',
      hasPhoto: config.hasPhoto,
      thumbnailDataUrl: createThumbnail(config),
      contentGuide: config.contentGuide,
      render: (view: ResumeViewModel) => renderResumeSheet(view, config)
    } satisfies ResumeTemplate
  ])
) as Record<ResumeTemplateId, ResumeTemplate>;

export function listResumeTemplates(): ResumeTemplate[] {
  return TEMPLATE_CONFIGS.map((config) => RESUME_TEMPLATES[config.id]);
}

export function getDefaultResumeTemplateId(): ResumeTemplateId {
  return 'orbit-color-4';
}

export function isResumeTemplateId(value: string): value is ResumeTemplateId {
  return Object.prototype.hasOwnProperty.call(RESUME_TEMPLATES, value);
}

export function renderResumeTemplate(templateId: ResumeTemplateId, view: ResumeViewModel): string {
  return (RESUME_TEMPLATES[templateId] ?? RESUME_TEMPLATES[getDefaultResumeTemplateId()]).render(view);
}

export function getResumeTemplateContentGuide(templateId: ResumeTemplateId): ResumeTemplateContentGuide {
  return (RESUME_TEMPLATES[templateId] ?? RESUME_TEMPLATES[getDefaultResumeTemplateId()]).contentGuide;
}

export function getResumeTemplateContentBudget(templateId: ResumeTemplateId): ResumeTemplateContentBudget {
  return getResumeTemplateContentGuide(templateId).contentBudget;
}

/** A4 @ 96dpi，工作台父级缩放用同一基准 */
export const RESUME_A4_WIDTH_PX = 794;
export const RESUME_A4_HEIGHT_PX = 1123;

export interface ResumeHtmlDocumentOptions {
  /**
   * preview：无外边距，刚好 A4 尺寸，供工作台父级 transform 缩放。
   * print（默认）：带边距阴影，导出/打印 1:1。
   */
  mode?: 'preview' | 'print';
}

export function buildResumeHtmlDocumentFromSheet(
  sheetHtml: string,
  title: string,
  options: ResumeHtmlDocumentOptions = {}
): string {
  const isPreview = options.mode === 'preview';
  const chromeStyles = isPreview
    ? [
        'html,body{margin:0;padding:0;background:#dfe3e8;}',
        `body{width:${RESUME_A4_WIDTH_PX}px;min-height:${RESUME_A4_HEIGHT_PX}px;}`,
        `@page{size:A4;margin:0;}`,
        `.resume-print-page{margin:0;width:${RESUME_A4_WIDTH_PX}px;box-shadow:none;}`
      ].join('')
    : [
        'body{margin:0;background:#f3f5f8;padding:24px;}',
        '@page{size:A4;margin:0;}',
        '@media print{body{background:#fff;padding:0;} .resume-print-page{box-shadow:none!important;margin:0!important;}}',
        `.resume-print-page{margin:0 auto;box-shadow:0 18px 48px rgba(30,41,59,.14);width:${RESUME_A4_WIDTH_PX}px;}`
      ].join('');

  return [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    `<title>${escapeHtml(title)} - 简历</title>`,
    '<style>',
    resumeTemplateCss(),
    chromeStyles,
    '</style>',
    '</head>',
    '<body>',
    `<div class="resume-print-page">${sheetHtml}</div>`,
    '</body>',
    '</html>'
  ].join('');
}

function renderResumeSheet(view: ResumeViewModel, config: TemplateConfig): string {
  if (config.layout === 'orbit') {
    return renderOrbitSheet(view, config);
  }

  return renderLocalHongfengSheet(view, config);
}

function renderOrbitSheet(view: ResumeViewModel, config: TemplateConfig): string {
  const orbitSections = splitOrbitSections(view);

  return `
    <div xmlns="http://www.w3.org/1999/xhtml" class="resume-template resume-template-orbit ${config.id}" style="${templateVariables(
      config
    )}">
      <aside class="orbit-sidebar">
        <div class="orbit-profile">
          ${renderPhoto(view, 'orbit-photo')}
          <h1>${escapeHtml(view.candidateName)}</h1>
          <p>${escapeHtml(view.title)}</p>
        </div>
        ${renderBasicInfoSection(view, 'orbit-side')}
        ${orbitSections.sidebarSections.map((section) => renderOrbitSidebarSection(section)).join('')}
      </aside>
      <main class="orbit-main">
        ${orbitSections.mainSections.map((section) => renderOrbitMainSection(section)).join('')}
      </main>
    </div>
  `;
}

function splitOrbitSections(view: ResumeViewModel): {
  sidebarSections: ResumeDraftSection[];
  mainSections: ResumeDraftSection[];
} {
  const sectionsWithEducation = withEducationSection(view, view.sections);
  const skillSections = sectionsWithEducation.filter(
    (section) => section.kind === 'tags' || /技能|关键词|能力标签|skill/i.test(section.title)
  );
  const sidebarSections = sectionsWithEducation.filter((section) => /教育|证书|作品|奖项|基本信息/i.test(section.title));
  const bodySections = sectionsWithEducation.filter(
    (section) => !skillSections.includes(section) && !sidebarSections.includes(section)
  );

  return {
    sidebarSections,
    mainSections: [...bodySections, ...skillSections]
  };
}

function renderLocalHongfengSheet(view: ResumeViewModel, config: TemplateConfig): string {
  const summary = view.sections[0];
  const restSections = summary ? view.sections.slice(1) : view.sections;

  return `
    <div xmlns="http://www.w3.org/1999/xhtml" class="resume-template resume-template-local-hongfeng ${config.id}" style="${templateVariables(
      config
    )}">
      <div class="local-page">
        <header class="local-header">
          <div class="local-header-main">
            <h1>${escapeHtml(view.candidateName)}</h1>
            <p>${escapeHtml(view.title)}</p>
            ${renderBasicInfoSection(view, 'local')}
            <div class="local-gradient"></div>
          </div>
          ${renderPhoto(view, 'local-photo')}
        </header>
        ${
          summary
            ? `<section class="local-section">
                <h2>${escapeHtml(summary.title)}</h2>
                ${renderSectionBody(summary, 'local')}
              </section>`
            : ''
        }
        ${withEducationSection(view, restSections).map((section) => `<section class="local-section"><h2>${escapeHtml(section.title)}</h2>${renderSectionBody(section, 'local')}</section>`).join('')}
      </div>
    </div>
  `;
}

function withEducationSection(view: ResumeViewModel, sections: ResumeDraftSection[]): ResumeDraftSection[] {
  if (
    view.educationExperiences.length === 0 ||
    sections.some((section) => /教育|证书|education/i.test(section.title))
  ) {
    return sections;
  }

  return [
    ...sections,
    {
      title: '教育背景',
      kind: 'list',
      bullets: view.educationExperiences
    }
  ];
}

function renderBasicInfoSection(view: ResumeViewModel, variant: string): string {
  if (view.personalInfo.length === 0) {
    return '';
  }

  return `
    <section class="${variant}-basic-info">
      <h2>基本信息</h2>
      <ul>
        ${view.personalInfo.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
      </ul>
    </section>
  `;
}

function renderOrbitMainSection(section: ResumeDraftSection): string {
  return `
    <section class="orbit-section">
      <h2><span></span>${escapeHtml(section.title)}</h2>
      ${renderSectionBody(section, 'orbit')}
    </section>
  `;
}

function renderOrbitSidebarSection(section: ResumeDraftSection): string {
  return `
    <section class="orbit-side-section">
      <h2>${escapeHtml(section.title)}</h2>
      ${renderSectionBody(section, 'orbit-side')}
    </section>
  `;
}

function renderSectionBody(section: ResumeDraftSection, variant: string): string {
  if (section.kind === 'paragraph') {
    return `<p class="${variant}-paragraph">${escapeHtml(section.content ?? '')}</p>`;
  }

  if (section.kind === 'tags') {
    return `<div class="${variant}-tags">${(section.tags ?? []).map((tag) => `<span>${escapeHtml(tag)}</span>`).join('')}</div>`;
  }

  if (section.kind === 'experience') {
    return renderExperienceList(section.items ?? [], variant);
  }

  return `<ul class="${variant}-list">${(section.bullets ?? []).map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join('')}</ul>`;
}

function renderExperienceList(items: ResumeDraftSectionItem[], variant: string): string {
  return `
    <div class="${variant}-experience">
      ${items
        .map(
          (item) => `
            <article class="${variant}-item">
              ${renderExperienceHeader(item, variant)}
              ${item.text ? `<p class="${variant}-item-text">${escapeHtml(item.text)}</p>` : ''}
              ${
                item.bullets?.length
                  ? `<ul>${item.bullets.map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join('')}</ul>`
                  : ''
              }
              ${item.tags?.length ? `<div class="${variant}-tags">${item.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
            </article>
          `
        )
        .join('')}
    </div>
  `;
}

function renderExperienceHeader(item: ResumeDraftSectionItem, variant: string): string {
  if (variant === 'orbit') {
    const timing = extractTimingText(item.subtitle);
    const meta = removeTimingText(item.subtitle);

    return `
      <div class="${variant}-item-head">
        <div class="${variant}-item-copy">
          ${item.title ? `<h3>${escapeHtml(item.title)}</h3>` : ''}
          <p class="${variant}-item-meta">${meta ? escapeHtml(meta) : '&nbsp;'}</p>
        </div>
        <p class="${variant}-item-time">${timing ? escapeHtml(timing) : '&nbsp;'}</p>
      </div>
    `;
  }

  return `
    <div class="${variant}-item-head">
      ${item.title ? `<h3>${escapeHtml(item.title)}</h3>` : ''}
      ${item.subtitle ? `<p>${escapeHtml(item.subtitle)}</p>` : ''}
    </div>
  `;
}

function extractTimingText(value?: string): string {
  if (!value) {
    return '';
  }

  const match = value.match(
    /((?:19|20)\d{2}(?:[./-]\d{1,2})?\s*(?:[~-]|至今|至今|—|–|到)\s*(?:(?:19|20)\d{2}(?:[./-]\d{1,2})?|至今)|(?:19|20)\d{2}(?:[./-]\d{1,2})?)/u
  );

  return match?.[0]?.trim() ?? '';
}

function removeTimingText(value?: string): string {
  if (!value) {
    return '';
  }

  const timing = extractTimingText(value);
  if (!timing) {
    return value.trim();
  }

  return value.replace(timing, '').replace(/^[|/｜\-\s]+|[|/｜\-\s]+$/g, '').trim();
}

function renderPhoto(view: ResumeViewModel, className: string): string {
  if (view.candidatePhotoDataUrl) {
    return `<img class="${className}" src="${escapeAttribute(view.candidatePhotoDataUrl)}" alt="${escapeAttribute(view.candidateName)}" />`;
  }

  return `<div class="${className} photo-placeholder">${escapeHtml(view.candidateName.slice(0, 1) || '简')}</div>`;
}

function templateVariables(config: TemplateConfig): string {
  return `--accent:${config.accent};`;
}

function createThumbnail(config: TemplateConfig): string {
  const isOrbit = config.layout === 'orbit';
  const layoutMarks = isOrbit
    ? [
        '<rect x="18" y="24" width="44" height="220" fill="rgba(255,255,255,.22)"/>',
        '<circle cx="40" cy="54" r="14" fill="white" opacity=".82"/>',
        '<rect x="28" y="80" width="24" height="4" rx="2" fill="white" opacity=".9"/>',
        '<rect x="26" y="96" width="28" height="3" rx="1.5" fill="white" opacity=".66"/>',
        '<rect x="26" y="108" width="24" height="3" rx="1.5" fill="white" opacity=".66"/>'
      ].join('')
    : '<rect x="20" y="28" width="122" height="34" fill="white" opacity=".94"/><rect x="142" y="28" width="30" height="40" fill="white" opacity=".76"/>';
  const bodyX = isOrbit ? 78 : 24;
  const bodyWidth = isOrbit ? 82 : 116;
  const bodySubWidth = isOrbit ? 94 : 144;
  const bodyMarks = Array.from({ length: 5 }, (_, index) => {
    const y = 92 + index * 32;
    return `<rect x="${bodyX}" y="${y}" width="${bodyWidth}" height="5" rx="2" fill="white" opacity=".82"/><rect x="${bodyX}" y="${y + 11}" width="${bodySubWidth}" height="4" rx="2" fill="white" opacity=".46"/>`;
  }).join('');
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="192" height="272" viewBox="0 0 192 272">
      <rect width="192" height="272" fill="${config.accent}"/>
      <rect x="10" y="10" width="172" height="252" rx="4" fill="rgba(255,255,255,.18)"/>
      ${layoutMarks}
      ${bodyMarks}
      <text x="20" y="250" fill="white" font-size="13" font-family="Arial, sans-serif">${escapeHtml(config.name)}</text>
    </svg>
  `;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function createOrbitGuide(templateName: string): ResumeTemplateContentGuide {
  return {
    templateName,
    writingStyle: '左侧彩色栏承载基础信息与教育证书，主栏承载职业简介、核心经历、项目成果，技能区放在正文最下方。经历 subtitle 写时间。文风要像正式求职简历，而不是技术笔记：先价值后细节，跨行业经历要做职能转译包装。',
    contentBudget: {
      sectionsMax: 5,
      sectionTitleMaxChars: 14,
      paragraphMaxChars: 140,
      listBulletsMax: 3,
      experienceItemsMax: 3,
      bulletsPerItemMax: 3,
      bulletMaxChars: 56,
      tagsMax: 10,
      tagMaxChars: 16
    },
    sectionPlan: [
      {
        title: '职业简介',
        kind: 'paragraph',
        guidance: '100-140 字。写成投递主张：定位 + 转型/优势故事 + 2-3 个能力支柱 + 能交付什么。避免“具备…熟悉…”空话。'
      },
      {
        title: '核心经历',
        kind: 'experience',
        guidance: '2-3 段。标题面向目标岗；bullet=动作+场景+方法+结果。旧行业经历要转译成可迁移能力，不要只写执行细节。'
      },
      {
        title: '项目成果',
        kind: 'experience',
        guidance: '2-3 个项目。突出 0-1、上线/交付、用户/业务反馈、AI 能力落地；每项 2-3 条短 bullet。'
      },
      {
        title: '技能栈',
        kind: 'tags',
        guidance: '8-10 个精选词，按目标岗相关性排序；删除堆砌且弱相关的技术词。'
      },
      {
        title: '教育证书',
        kind: 'list',
        guidance: '只写用户明确提供的学校、专业、学历或证书。没有明确事实则省略。'
      }
    ],
    exampleDraft: {
      title: '前端工程师',
      sections: [
        {
          title: '职业简介',
          kind: 'paragraph',
          content: '具备中后台前端开发经验，熟悉 React、TypeScript 与复杂业务组件交付，能围绕目标岗位要求强化性能优化、协作沟通和工程化实践。'
        },
        {
          title: '核心经历',
          kind: 'experience',
          items: [
            {
              title: '企业级前端开发经历',
              subtitle: '2021-2024',
              bullets: ['负责业务模块开发与联调，沉淀可复用表单和权限组件', '参与需求拆解、排期评估和跨端问题定位，保障版本按期交付']
            }
          ]
        },
        {
          title: '项目成果',
          kind: 'experience',
          items: [
            {
              title: '候选人管理系统',
              bullets: ['完成核心页面和状态管理设计，提升复杂列表与筛选场景的维护性', '围绕性能瓶颈优化渲染和接口调用，改善用户操作体验']
            }
          ]
        },
        {
          title: '技能栈',
          kind: 'tags',
          tags: ['React', 'TypeScript', 'Vite', '组件化', '性能优化', '复杂表单', '权限系统', '协作交付']
        }
      ]
    }
  };
}

function createLocalHongfengGuide(): ResumeTemplateContentGuide {
  return {
    templateName: '本地弘丰模板',
    writingStyle: '参考用户提供的本地 HTML：顶部姓名、职位和证件照，正文为英文式模块标题、细字号高密度内容、紫色强调线。适合一页定制投递。',
    contentBudget: {
      sectionsMax: 6,
      sectionTitleMaxChars: 24,
      paragraphMaxChars: 120,
      listBulletsMax: 4,
      experienceItemsMax: 3,
      bulletsPerItemMax: 3,
      bulletMaxChars: 52,
      tagsMax: 12,
      tagMaxChars: 18
    },
    sectionPlan: [
      { title: 'Professional Summary', kind: 'paragraph', guidance: '100-130 字，写清目标岗位匹配、行业经验、工具能力和交付闭环。' },
      { title: 'Core Competencies', kind: 'tags', guidance: '8-12 个核心能力标签，偏能力和业务场景。' },
      { title: 'Work Experience', kind: 'experience', guidance: '2 段左右工作经历，每段标题具体，bullet 短而密。' },
      { title: 'Projects', kind: 'experience', guidance: '2-3 个项目，每项可用 text 或 bullet 写出贡献，tags 写技术/方法。' },
      { title: 'Education', kind: 'list', guidance: '只写明确学校、专业、学历、证书。' },
      { title: 'Skills', kind: 'list', guidance: '按 AI 工具、开发技术、数据部署、工作方式等分组写。' }
    ],
    exampleDraft: {
      title: 'AI 产品经理',
      sections: [
        {
          title: 'Professional Summary',
          kind: 'paragraph',
          content: '面向 AI 应用与业务提效场景，具备检测行业项目协调经验和 AI 工具产品化实践，能从业务痛点出发完成需求分析、方案设计、开发协同和上线验证。'
        },
        {
          title: 'Core Competencies',
          kind: 'tags',
          tags: ['AI 应用', '需求分析', '业务流程', 'RAG', 'Agent', '客户沟通', '原型设计', '项目推进']
        },
        {
          title: 'Work Experience',
          kind: 'experience',
          items: [
            {
              title: '第三方检测行业项目协调',
              subtitle: '客户沟通 / 流程跟进 / 交付管理',
              bullets: ['协调测试项目排期、客户沟通和交付跟进，保障项目按时推进', '沉淀流程问题与客户需求，为产品化方案提供业务输入']
            }
          ]
        },
        {
          title: 'Projects',
          kind: 'experience',
          items: [
            {
              title: 'AI 与 macOS 工具项目',
              text: '完成 AI 工具需求分析、交互原型、功能验收和上线流程，集成大模型 API、RAG 与 Agent 能力。',
              tags: ['AI 工具', 'macOS', 'RAG', 'Agent']
            }
          ]
        }
      ]
    }
  };
}

function resumeTemplateCss(): string {
  return `
    *{box-sizing:border-box;}
    .resume-template{width:794px;min-height:1123px;background:#fff;color:#333;font-family:Arial,"Microsoft YaHei","PingFang SC",sans-serif;font-size:13px;line-height:1.58;overflow:hidden;}
    .resume-template h1,.resume-template h2,.resume-template h3,.resume-template p,.resume-template ul{margin:0;}
    .resume-template ul{padding-left:18px;}
    .resume-template li{margin:3px 0;}
    .resume-template img{object-fit:cover;}
    .photo-placeholder{display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.2);font-weight:700;}

    .resume-template-orbit{position:relative;display:grid;grid-template-columns:240px 554px;background:var(--accent);}
    .orbit-main{background:#fff;padding:54px 38px 52px 300px;grid-column:1 / 3;min-height:1123px;}
    .orbit-sidebar{position:absolute;left:0;top:0;bottom:0;width:240px;background:var(--accent);color:#fff;}
    .orbit-profile{padding:30px;text-align:center;background:rgba(0,0,0,.18);}
    .orbit-profile h1{font-size:30px;line-height:1.15;font-weight:900;margin-top:14px;color:#fff;}
    .orbit-profile p{font-size:15px;color:rgba(255,255,255,.72);margin-top:8px;}
    .orbit-photo{width:92px;height:92px;border-radius:50%;border:4px solid rgba(255,255,255,.35);}
    .orbit-side-section{padding:20px 30px 0;}
    .orbit-side-section h2{font-size:16px;text-transform:uppercase;letter-spacing:0;color:#fff;margin-bottom:9px;}
    .orbit-side-section p,.orbit-side-section li{color:rgba(255,255,255,.9);font-size:12px;line-height:1.48;}
    .orbit-side-basic-info{padding:18px 30px 0;}
    .orbit-side-basic-info h2{font-size:16px;color:#fff;margin-bottom:8px;}
    .orbit-side-basic-info ul{list-style:none;padding:0;}
    .orbit-side-basic-info li{color:rgba(255,255,255,.92);font-size:12px;line-height:1.46;margin:4px 0;word-break:break-all;}
    .orbit-side-tags,.orbit-side-list{display:flex;flex-direction:column;gap:7px;padding:0;}
    .orbit-side-tags span{color:rgba(255,255,255,.92);}
    .orbit-section{margin-bottom:28px;}
    .orbit-section h2{font-size:18px;font-weight:600;text-transform:uppercase;color:color-mix(in srgb,var(--accent),#000 18%);margin-bottom:12px;display:flex;align-items:center;gap:12px;}
    .orbit-section h2 span{display:inline-block;width:11px;height:11px;border-radius:50%;background:color-mix(in srgb,var(--accent),#000 18%);flex:0 0 11px;}
    .orbit-paragraph{font-size:12px;line-height:1.56;color:#545e6c;}
    .orbit-item{margin-bottom:18px;break-inside:avoid;}
    .orbit-item-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:5px;}
    .orbit-item-copy{flex:1;min-width:0;}
    .orbit-item-head h3{font-size:15px;font-weight:600;color:#3f4650;}
    .orbit-item-meta{font-size:11px;color:#8fa3c3;line-height:1.35;margin-top:2px;min-height:14px;}
    .orbit-item-time{font-size:11px;color:#97aac3;white-space:nowrap;min-width:78px;text-align:right;line-height:1.35;}
    .orbit-item-text,.orbit-item li{color:#545e6c;line-height:1.5;}
    .orbit-item ul{margin-top:5px;}
    .orbit-item li{margin:4px 0;}
    .orbit-tags{display:flex;flex-wrap:wrap;gap:5px;}
    .orbit-tags span{border:1px solid rgba(0,0,0,.12);border-radius:3px;padding:1px 7px;color:#545e6c;background:#f5f5f5;font-size:11px;line-height:1.4;}

    .resume-template-local-hongfeng{background:#f5f5f5;padding:18px;}
    .local-page{background:#fff;min-height:1087px;padding:34px 38px;}
    .local-header{display:flex;align-items:flex-start;gap:24px;margin-bottom:20px;}
    .local-header-main{flex:1;min-width:0;}
    .local-header h1{font-size:30px;line-height:1.1;color:#151515;margin-bottom:8px;}
    .local-header p{font-size:15px;color:#333;margin-bottom:12px;}
    .local-basic-info{margin:0 0 10px;}
    .local-basic-info h2{display:none;}
    .local-basic-info ul{display:flex;flex-wrap:wrap;gap:3px 12px;list-style:none;padding:0;}
    .local-basic-info li{font-size:10.5px;color:#555;margin:0;}
    .local-gradient{height:5px;border-radius:999px;background:linear-gradient(90deg,#7b2cbf,#e0aaff,#ff6b6b);}
    .local-photo{width:92px;height:112px;border:2px solid #fff;box-shadow:0 0 0 1px #d9d9d9;}
    .local-section{margin-bottom:18px;break-inside:avoid;}
    .local-section h2{font-size:14px;font-weight:700;color:#7b2cbf;border-bottom:1px solid #dadada;padding-bottom:5px;margin-bottom:8px;text-transform:none;}
    .local-paragraph,.local-list,.local-item-text,.local-item li{font-size:11.5px;color:#333;line-height:1.55;}
    .local-tags{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}
    .local-tags span{font-size:10.5px;background:#f4efff;color:#4b1679;border-radius:2px;padding:4px 6px;}
    .local-item{margin-bottom:13px;break-inside:avoid;}
    .local-item-head{display:flex;justify-content:space-between;gap:10px;margin-bottom:3px;}
    .local-item-head h3{font-size:12.5px;color:#6b21a8;}
    .local-item-head p{font-size:10.5px;color:#777;white-space:nowrap;}
    .local-item .local-tags{display:flex;flex-wrap:wrap;margin-top:4px;}
  `;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttribute(value: string): string {
  return escapeHtml(value).replace(/`/g, '&#96;');
}
