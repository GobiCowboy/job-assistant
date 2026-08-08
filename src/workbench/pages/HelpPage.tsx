import { BookOpen, CheckCircle, ListNumbers, Question } from '@phosphor-icons/react';
import bundledHelp from '../../../release-content/help/0.1.0.json';
import type { HelpDocument } from '../../shared/services/version-content';
import { PageLayout } from '../components/PageLayout';

const iconMap = {
  'list-numbers': ListNumbers,
  'book-open': BookOpen,
  'check-circle': CheckCircle,
  question: Question
} as const;

type HelpSection = HelpDocument['sections'][number];

interface HelpPageProps {
  document?: HelpDocument;
  embedded?: boolean;
}

export function HelpPage({ document = bundledHelp as HelpDocument, embedded = false }: HelpPageProps) {
  if (embedded) return <EmbeddedHelp document={document} />;

  return (
    <PageLayout title={document.title} className="support-page">
      <HelpDirectory document={document} />
    </PageLayout>
  );
}

function HelpDirectory({ document }: { document: HelpDocument }) {
  return (
    <div className="support-layout">
      <nav className="support-nav surface" aria-label="帮助目录">
        <div className="surface-title"><h2>帮助目录</h2></div>
        <div className="support-nav-list">
          {document.sections.map((section) => {
            const Icon = iconMap[section.icon as keyof typeof iconMap];
            return <a key={section.id} className="support-nav-item" href={`#help-${section.id}`}><Icon size={17} /><span>{section.title}</span></a>;
          })}
        </div>
      </nav>
      <HelpArticle document={document} />
    </div>
  );
}

function EmbeddedHelp({ document }: { document: HelpDocument }) {
  return (
    <article className="support-article surface support-embedded-help">
      <div className="support-article-header">
        <span className="focus-kicker">帮助中心</span>
        <h2>{document.title}</h2>
        <p>从职位采集到分析和简历整理，快速了解智聘工作站的工作流。</p>
      </div>
      <div className="support-help-cards">
        {document.sections.map((section) => <HelpSectionCard key={section.id} section={section} />)}
      </div>
    </article>
  );
}

function HelpArticle({ document }: { document: HelpDocument }) {
  const first = document.sections[0];
  return (
    <article className="support-article surface">
      <div className="support-article-header">
        <span className="focus-kicker">{first.title}</span>
        <h2>{first.heading}</h2>
        <p>{first.description}</p>
      </div>
      <div className="support-steps">
        {first.steps.map((step, index) => <HelpStep key={step.title} number={String(index + 1)} title={step.title} text={step.text} />)}
      </div>
      {first.note && <div className="support-note"><BookOpen size={18} /><span>{first.note}</span></div>}
    </article>
  );
}

function HelpSectionCard({ section }: { section: HelpSection }) {
  const Icon = iconMap[section.icon as keyof typeof iconMap];
  return (
    <section className="support-help-card" id={`help-${section.id}`}>
      <div className="support-help-card-heading">
        <Icon size={18} />
        <div><h3>{section.title}</h3><p>{section.description}</p></div>
      </div>
      <div className="support-help-card-steps">
        {section.steps.map((step, index) => <HelpStep key={step.title} number={String(index + 1)} title={step.title} text={step.text} />)}
      </div>
      {section.note && <div className="support-note"><BookOpen size={17} /><span>{section.note}</span></div>}
    </section>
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
