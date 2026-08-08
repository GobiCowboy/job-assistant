import { BookOpen, CheckCircle, ListNumbers, Question } from '@phosphor-icons/react';
import { useState } from 'react';
import { PageLayout } from '../components/PageLayout';

const helpSections = [
  { title: '快速开始', icon: ListNumbers },
  { title: '采集职位', icon: BookOpen },
  { title: '职位分析', icon: CheckCircle },
  { title: '常见问题', icon: Question }
];

const helpContent = {
  快速开始: {
    title: '用 Job助手沉淀你的职位库',
    description: '正常浏览招聘网站，职位数据会在本地自动整理，之后可以继续分析和准备简历。',
    steps: [
      ['打开招聘网站', '进入智联招聘或 BOSS 直聘，搜索你关注的岗位。'],
      ['正常浏览职位', '浏览列表、打开详情或按需开启自动 Hover。'],
      ['查看工作台', '回到工作台查看已采集职位、分析结果和简历策略。']
    ]
  },
  采集职位: {
    title: '让职位数据自然进入工作台',
    description: 'Job助手默认只观察你正常浏览时已经返回的数据，不主动请求招聘网站接口。',
    steps: [
      ['浏览列表', '打开招聘网站列表页，插件会捕获已返回的职位摘要。'],
      ['查看详情', '点击职位或手动 Hover，让网站自然加载详情。'],
      ['开启补全', '需要更完整数据时，再主动开启当前页自动 Hover。']
    ]
  },
  职位分析: {
    title: '从职位列表找到值得关注的岗位',
    description: '职位分析会结合已保存职位和个人画像，帮助你判断匹配度和投递优先级。',
    steps: [
      ['完善画像', '先在个人画像中填写目标职位、技能和经历。'],
      ['选择职位', '在职位分析页选择一个或多个已采集职位。'],
      ['主动分析', '点击分析后查看推荐、考虑或跳过建议。']
    ]
  },
  常见问题: {
    title: '关于本地数据和 AI 操作',
    description: '了解采集、分析和数据保存边界，遇到问题时可以先从这里排查。',
    steps: [
      ['数据在哪里', '职位和画像默认保存在浏览器本地 IndexedDB。'],
      ['什么时候联网', '只有主动发起 AI 操作时，相关内容才会发送到对应服务。'],
      ['如何备份', '在数据采集页导出 JSON 或 CSV，保存到本地。']
    ]
  }
} as const;

export function HelpPage() {
  const [activeTitle, setActiveTitle] = useState<keyof typeof helpContent>('快速开始');
  const content = helpContent[activeTitle];

  return (
    <PageLayout title="使用帮助" className="support-page">
      <div className="support-layout">
        <nav className="support-nav surface" aria-label="帮助目录">
          <div className="surface-title"><h2>帮助目录</h2></div>
          <div className="support-nav-list">
            {helpSections.map(({ title, icon: Icon }) => (
              <button key={title} className={`support-nav-item ${activeTitle === title ? 'is-active' : ''}`} type="button" onClick={() => setActiveTitle(title as keyof typeof helpContent)}>
                <Icon size={17} />
                <span>{title}</span>
              </button>
            ))}
          </div>
        </nav>

        <article className="support-article surface">
          <div className="support-article-header">
            <span className="focus-kicker">{activeTitle}</span>
            <h2>{content.title}</h2>
            <p>{content.description}</p>
          </div>
          <div className="support-steps">
            {content.steps.map(([title, text], index) => <HelpStep key={title} number={String(index + 1)} title={title} text={text} />)}
          </div>
          <div className="support-note">
            <BookOpen size={18} />
            <span>职位和画像默认保存在浏览器本地；只有你主动发起 AI 操作时，相关内容才会发送到对应服务。</span>
          </div>
        </article>
      </div>
    </PageLayout>
  );
}

function HelpStep({ number, title, text }: { number: string; title: string; text: string }) {
  return (
    <div className="support-step">
      <span className="support-step-number">{number}</span>
      <div><strong>{title}</strong><p>{text}</p></div>
    </div>
  );
}
