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
    id: 'local-guojin-hongfeng',
    name: '弘丰 · 宽松一页',
    source: 'cv-guojin-shanxi-hongfeng-2026-06-24.html',
    hasPhoto: true,
    layout: 'local-hongfeng',
    accent: '#D24726',
    contentGuide: createLocalHongfengGuide()
  },
  {
    id: 'orbit-color-4',
    name: 'Orbit 橙 · 紧凑双栏（内容多）',
    source: 'xriley/Orbit-Theme orbit-4',
    hasPhoto: true,
    layout: 'orbit',
    accent: '#D24726',
    contentGuide: createOrbitGuide('Orbit · 紧凑双栏')
  },
  {
    id: 'orbit-color-6',
    name: 'Orbit 青灰 · 紧凑双栏',
    source: 'xriley/Orbit-Theme orbit-6',
    hasPhoto: true,
    layout: 'orbit',
    accent: '#4B6A78',
    contentGuide: createOrbitGuide('Orbit 青灰 · 紧凑双栏')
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
  // 默认宽松单栏：更适合当前一页、内容适中的投递场景
  return 'local-guojin-hongfeng';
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
          <p class="orbit-role">${escapeHtml(view.title)}</p>
        </div>
        <div class="orbit-side-body">
          ${renderBasicInfoSection(view, 'orbit-side')}
          ${orbitSections.sidebarSections.map((section) => renderOrbitSidebarSection(section)).join('')}
        </div>
      </aside>
      <main class="orbit-main">
        ${orbitSections.mainSections.map((section) => renderOrbitMainSection(section)).join('')}
      </main>
    </div>
  `;
}

/**
 * 双栏：
 * - 侧栏：教育/证书 + 技能（把短信息塞满左侧，避免大片空紫）
 * - 主栏：简介 / 经历 / 项目连续排布（不贴底、不拉大间距）
 */
function splitOrbitSections(view: ResumeViewModel): {
  sidebarSections: ResumeDraftSection[];
  mainSections: ResumeDraftSection[];
} {
  const sectionsWithEducation = withEducationSection(view, view.sections);
  const skillSections = sectionsWithEducation.filter(
    (section) => section.kind === 'tags' || /技能|关键词|能力标签|skill/i.test(section.title)
  );
  const educationSections = sectionsWithEducation.filter((section) =>
    /教育|证书|作品|奖项|基本信息/i.test(section.title)
  );
  const bodySections = sectionsWithEducation.filter(
    (section) => !skillSections.includes(section) && !educationSections.includes(section)
  );

  return {
    sidebarSections: [...educationSections, ...skillSections],
    mainSections: bodySections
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
          ${meta ? `<p class="${variant}-item-meta">${escapeHtml(meta)}</p>` : ''}
        </div>
        ${timing ? `<p class="${variant}-item-time">${escapeHtml(timing)}</p>` : ''}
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
    writingStyle:
      '紧凑双栏，适合内容偏多、需要压进一页的候选人：左侧头像/联系方式/教育/技能，右侧简介与经历项目。字号与间距偏紧，信息密度高。经历 subtitle 写时间。文风正式求职：先价值后细节，跨行业经历做职能转译包装。',
    contentBudget: {
      sectionsMax: 5,
      sectionTitleMaxChars: 14,
      paragraphMaxChars: 170,
      listBulletsMax: 4,
      experienceItemsMax: 3,
      bulletsPerItemMax: 4,
      bulletMaxChars: 68,
      tagsMax: 12,
      tagMaxChars: 16
    },
    sectionPlan: [
      {
        title: '职业简介',
        kind: 'paragraph',
        guidance: '130-170 字。写成投递主张：定位 + 转型/优势故事 + 2-3 个能力支柱 + 能交付什么。避免“具备…熟悉…”空话。'
      },
      {
        title: '核心经历',
        kind: 'experience',
        guidance: '2-3 段，每段 3-4 条 bullet。标题面向目标岗；bullet=动作+场景+方法+结果。旧行业经历要转译成可迁移能力。'
      },
      {
        title: '项目成果',
        kind: 'experience',
        guidance: '2-3 个项目。突出 0-1、上线/交付、用户/业务反馈、AI 能力落地；每项 2-3 条 bullet。'
      },
      {
        title: '技能栈',
        kind: 'tags',
        guidance: '8-12 个精选词（会放在左侧栏），按目标岗相关性排序。'
      },
      {
        title: '教育证书',
        kind: 'list',
        guidance: '只写用户明确提供的学校、专业、学历或证书（会放在左侧栏）。没有明确事实则省略。'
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
    templateName: '弘丰 · 宽松一页',
    writingStyle:
      '单栏一页：适合内容适中、经历不堆砌的候选人。字号清晰可读，章节间距适中，务必压在一页内，禁止为撑版面而拉大空白。顶部姓名+职位+证件照+联系方式，紫色强调线；正文中文模块。',
    contentBudget: {
      sectionsMax: 6,
      sectionTitleMaxChars: 14,
      paragraphMaxChars: 160,
      listBulletsMax: 4,
      experienceItemsMax: 3,
      bulletsPerItemMax: 3,
      bulletMaxChars: 60,
      tagsMax: 12,
      tagMaxChars: 16
    },
    sectionPlan: [
      {
        title: '职业简介',
        kind: 'paragraph',
        guidance: '120-160 字。投递主张：定位 + 优势故事 + 能力支柱 + 能交付什么。'
      },
      {
        title: '核心经历',
        kind: 'experience',
        guidance: '2 段为主，每段 2-3 条 bullet。标题具体；bullet=动作+场景+结果。'
      },
      {
        title: '项目成果',
        kind: 'experience',
        guidance: '2 个项目即可，每项 2-3 条 bullet，突出上线/交付/用户价值。'
      },
      {
        title: '技能栈',
        kind: 'tags',
        guidance: '8-12 个精选词，偏目标岗能力与业务场景。'
      },
      {
        title: '教育背景',
        kind: 'list',
        guidance: '只写明确学校、专业、学历、证书。'
      }
    ],
    exampleDraft: {
      title: 'AI 产品经理',
      sections: [
        {
          title: '职业简介',
          kind: 'paragraph',
          content:
            '面向 AI 应用与业务提效场景，具备检测行业项目协调经验和 AI 工具产品化实践，能从业务痛点出发完成需求分析、方案设计、开发协同和上线验证。'
        },
        {
          title: '核心经历',
          kind: 'experience',
          items: [
            {
              title: '第三方检测行业项目协调',
              subtitle: '2020-2024',
              bullets: [
                '协调测试项目排期、客户沟通和交付跟进，保障项目按时推进',
                '沉淀流程问题与客户需求，为产品化方案提供业务输入'
              ]
            }
          ]
        },
        {
          title: '项目成果',
          kind: 'experience',
          items: [
            {
              title: 'AI 与 macOS 工具项目',
              bullets: [
                '完成需求分析、交互原型、功能验收和上线流程',
                '集成大模型 API、RAG 与 Agent 能力，降低使用门槛'
              ]
            }
          ]
        },
        {
          title: '技能栈',
          kind: 'tags',
          tags: ['AI 应用', '需求分析', '业务流程', '原型设计', '项目推进', '客户沟通']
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

    /* —— Orbit 双栏：真 grid，侧栏满高着色，主栏自然流式 —— */
    .resume-template-orbit{
      display:grid;
      grid-template-columns:250px 544px;
      width:794px;
      min-height:1123px;
      background:#fff;
      align-items:stretch;
    }
    .orbit-sidebar{
      background:var(--accent);
      color:#fff;
      display:flex;
      flex-direction:column;
      min-height:1123px;
    }
    .orbit-profile{
      padding:28px 22px 22px;
      text-align:center;
      background:rgba(0,0,0,.16);
    }
    .orbit-photo{
      width:96px;
      height:96px;
      border-radius:50%;
      border:3px solid rgba(255,255,255,.42);
      display:block;
      margin:0 auto;
      background:rgba(255,255,255,.12);
    }
    .orbit-photo.photo-placeholder{font-size:28px;color:#fff;}
    .orbit-profile h1{
      margin-top:14px;
      font-size:28px;
      line-height:1.15;
      font-weight:800;
      color:#fff;
      letter-spacing:.02em;
    }
    .orbit-role{
      margin-top:8px;
      font-size:13px;
      line-height:1.35;
      color:rgba(255,255,255,.82);
      font-weight:500;
    }
    .orbit-side-body{padding:10px 0 36px;}
    .orbit-side-basic-info,
    .orbit-side-section{
      padding:18px 22px 6px;
    }
    .orbit-side-basic-info h2,
    .orbit-side-section h2{
      margin:0 0 10px;
      padding-bottom:7px;
      border-bottom:1px solid rgba(255,255,255,.28);
      font-size:13px;
      font-weight:700;
      letter-spacing:.06em;
      color:#fff;
    }
    .orbit-side-basic-info ul{
      list-style:none;
      padding:0;
      margin:0;
    }
    .orbit-side-basic-info li{
      margin:0 0 8px;
      font-size:12px;
      line-height:1.45;
      color:rgba(255,255,255,.94);
      word-break:break-all;
    }
    .orbit-side-basic-info li:last-child{margin-bottom:0;}
    .orbit-side-list{
      margin:0;
      padding-left:16px;
      list-style:disc;
    }
    .orbit-side-list li{
      margin:0 0 7px;
      font-size:12px;
      line-height:1.5;
      color:rgba(255,255,255,.94);
    }
    .orbit-side-paragraph{
      font-size:12px;
      line-height:1.55;
      color:rgba(255,255,255,.94);
      white-space:pre-wrap;
    }
    /* 技能进侧栏：竖向标签，把左侧撑起来 */
    .orbit-side-tags{
      display:flex;
      flex-wrap:wrap;
      gap:8px;
      padding-top:2px;
    }
    .orbit-side-tags span{
      display:inline-block;
      padding:4px 9px;
      border-radius:999px;
      border:1px solid rgba(255,255,255,.32);
      background:rgba(255,255,255,.12);
      color:#fff;
      font-size:11px;
      line-height:1.3;
      font-weight:500;
    }

    .orbit-main{
      background:#fff;
      padding:40px 36px 48px;
      min-height:1123px;
    }
    .orbit-section{margin:0 0 30px;}
    .orbit-section:last-child{margin-bottom:0;}
    .orbit-section h2{
      display:flex;
      align-items:center;
      gap:10px;
      margin:0 0 14px;
      padding-bottom:9px;
      border-bottom:1.5px solid color-mix(in srgb,var(--accent),#fff 72%);
      font-size:15px;
      font-weight:700;
      color:color-mix(in srgb,var(--accent),#000 12%);
      letter-spacing:.02em;
    }
    .orbit-section h2 span{
      display:inline-block;
      width:8px;
      height:8px;
      border-radius:50%;
      background:var(--accent);
      flex:0 0 8px;
    }
    .orbit-paragraph{
      font-size:12.5px;
      line-height:1.78;
      color:#3d4654;
      text-align:justify;
      white-space:pre-wrap;
    }
    .orbit-experience{display:flex;flex-direction:column;gap:18px;}
    .orbit-item{break-inside:avoid;}
    .orbit-item-head{
      display:flex;
      justify-content:space-between;
      align-items:flex-start;
      gap:12px;
      margin-bottom:7px;
    }
    .orbit-item-copy{flex:1;min-width:0;}
    .orbit-item-head h3{
      font-size:13.5px;
      font-weight:700;
      color:#1f2937;
      line-height:1.35;
    }
    .orbit-item-meta{
      margin-top:3px;
      font-size:11.5px;
      color:#6b7c93;
      line-height:1.35;
    }
    .orbit-item-time{
      flex:0 0 auto;
      font-size:11.5px;
      color:#6b7c93;
      white-space:nowrap;
      line-height:1.35;
      padding-top:2px;
    }
    .orbit-item-text,
    .orbit-item li{
      color:#3d4654;
      font-size:12.5px;
      line-height:1.72;
      white-space:pre-wrap;
    }
    .orbit-item ul{
      margin:6px 0 0;
      padding-left:18px;
    }
    .orbit-item li{margin:5px 0;}
    .orbit-tags{display:flex;flex-wrap:wrap;gap:7px;}
    .orbit-tags span{
      border:1px solid color-mix(in srgb,var(--accent),#fff 55%);
      border-radius:999px;
      padding:4px 10px;
      color:color-mix(in srgb,var(--accent),#000 22%);
      background:color-mix(in srgb,var(--accent),#fff 90%);
      font-size:11px;
      line-height:1.3;
      font-weight:500;
    }

    /* —— 弘丰 · 单栏一页：比旧版好读，但不把 A4 撑爆 —— */
    .resume-template-local-hongfeng{
      width:794px;
      min-height:1123px;
      max-height:1123px;
      background:#fff;
      color:#222;
      overflow:hidden;
    }
    .local-page{
      width:794px;
      min-height:1123px;
      max-height:1123px;
      padding:36px 42px 32px;
      background:#fff;
      box-sizing:border-box;
      overflow:hidden;
    }
    .local-header{
      display:flex;
      align-items:flex-start;
      justify-content:space-between;
      gap:22px;
      margin-bottom:20px;
    }
    .local-header-main{flex:1;min-width:0;padding-top:2px;}
    .local-header h1{
      font-size:30px;
      line-height:1.12;
      font-weight:800;
      color:#151515;
      margin:0 0 6px;
      letter-spacing:.02em;
    }
    .local-header-main > p{
      font-size:15px;
      line-height:1.3;
      color:#3a3a3a;
      margin:0 0 10px;
      font-weight:600;
    }
    .local-basic-info{margin:0 0 10px;}
    .local-basic-info h2{display:none;}
    .local-basic-info ul{
      display:flex;
      flex-wrap:wrap;
      gap:4px 14px;
      list-style:none;
      padding:0;
      margin:0;
    }
    .local-basic-info li{
      font-size:12px;
      color:#555;
      margin:0;
      line-height:1.4;
    }
    .local-gradient{
      height:5px;
      border-radius:999px;
      background:linear-gradient(90deg,#D24726 0 84%,#4472C4 84% 100%);
      margin-top:2px;
    }
    .local-photo{
      width:96px;
      height:118px;
      object-fit:cover;
      border:2px solid #fff;
      box-shadow:0 0 0 1px #d9d9d9;
      border-radius:2px;
      flex:0 0 auto;
      background:#FBE9E3;
    }
    .local-photo.photo-placeholder{
      font-size:28px;
      color:#D24726;
    }
    .local-section{
      margin:0 0 18px;
      break-inside:avoid;
    }
    .local-section:last-child{margin-bottom:0;}
    .local-section h2{
      font-size:15.5px;
      font-weight:800;
      color:#D24726;
      border-bottom:1px solid #EBCFC5;
      padding-bottom:6px;
      margin:0 0 10px;
      letter-spacing:.03em;
    }
    .local-paragraph{
      font-size:14.5px;
      line-height:1.72;
      color:#333;
      text-align:justify;
      white-space:pre-wrap;
    }
    .local-list{
      margin:0;
      padding-left:20px;
      list-style:disc;
    }
    .local-list li{
      font-size:14.5px;
      line-height:1.65;
      color:#333;
      margin:4px 0;
    }
    .local-experience{display:flex;flex-direction:column;gap:13px;}
    .local-item{break-inside:avoid;}
    .local-item-head{
      display:flex;
      justify-content:space-between;
      align-items:flex-start;
      gap:12px;
      margin-bottom:5px;
    }
    .local-item-head h3{
      font-size:14.5px;
      font-weight:700;
      color:#2F5597;
      line-height:1.35;
    }
    .local-item-head p{
      font-size:12.5px;
      color:#777;
      white-space:nowrap;
      line-height:1.35;
      padding-top:2px;
    }
    .local-item-text,
    .local-item li{
      font-size:14.5px;
      color:#333;
      line-height:1.68;
      white-space:pre-wrap;
    }
    .local-item ul{
      margin:3px 0 0;
      padding-left:20px;
    }
    .local-item li{margin:3px 0;}
    .local-tags{
      display:flex;
      flex-wrap:wrap;
      gap:8px;
    }
    .local-tags span{
      font-size:13px;
      line-height:1.3;
      font-weight:600;
      background:#FBE9E3;
      color:#A93B22;
      border-radius:5px;
      padding:6px 12px;
    }
    .local-item .local-tags{margin-top:6px;}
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
