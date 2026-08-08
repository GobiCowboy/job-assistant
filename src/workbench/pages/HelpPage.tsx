import { BookOpen, CheckCircle, ListNumbers, Question } from '@phosphor-icons/react';
import { useState } from 'react';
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

export function HelpPage({ document = bundledHelp as HelpDocument }: { document?: HelpDocument }) {
  const helpDocument = document;
  const [activeId, setActiveId] = useState(helpDocument.sections[0].id);
  const content: HelpSection = helpDocument.sections.find((section) => section.id === activeId) ?? helpDocument.sections[0];

  return (
    <PageLayout title={helpDocument.title} className="support-page">
      <div className="support-layout">
        <nav className="support-nav surface" aria-label="帮助目录">
          <div className="surface-title"><h2>帮助目录</h2></div>
          <div className="support-nav-list">
            {helpDocument.sections.map((section) => {
              const Icon = iconMap[section.icon as keyof typeof iconMap];
              return (
                <button key={section.id} className={`support-nav-item ${activeId === section.id ? 'is-active' : ''}`} type="button" onClick={() => setActiveId(section.id)}>
                  <Icon size={17} />
                  <span>{section.title}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <article className="support-article surface">
          <div className="support-article-header">
            <span className="focus-kicker">{content.title}</span>
            <h2>{content.heading}</h2>
            <p>{content.description}</p>
          </div>
          <div className="support-steps">
            {content.steps.map((step, index) => <HelpStep key={step.title} number={String(index + 1)} title={step.title} text={step.text} />)}
          </div>
          {content.note && <div className="support-note"><BookOpen size={18} /><span>{content.note}</span></div>}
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
