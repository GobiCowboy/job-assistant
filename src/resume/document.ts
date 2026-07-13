import type {
  ResumeDocument,
  ResumeDraft,
  ResumeDraftSection,
  RichTextNode
} from '../shared/models/job';

export function createResumeDocumentFromDraft(
  draft: ResumeDraft,
  templateId: string,
  now = new Date().toISOString()
): ResumeDocument {
  const sections = draft.sections?.length ? draft.sections : createLegacySections(draft);

  return {
    id: `resume-document:${draft.bucketId}`,
    bucketId: draft.bucketId,
    sourceDraftId: draft.id,
    templateId,
    title: draft.title,
    content: {
      type: 'doc',
      content: sections.flatMap(sectionToNodes)
    },
    version: 1,
    createdAt: now,
    updatedAt: now
  };
}

export function applyResumeDocumentToDraft(document: ResumeDocument, source: ResumeDraft): ResumeDraft {
  const sections = nodesToSections(document.content.content ?? []);
  const summarySection = sections.find((section) => /个人总结|简介|摘要/.test(section.title));

  return {
    ...source,
    title: document.title,
    sections,
    summary: summarySection?.content || source.summary
  };
}

export function touchResumeDocument(
  document: ResumeDocument,
  content: RichTextNode,
  now = new Date().toISOString()
): ResumeDocument {
  return {
    ...document,
    content,
    version: document.version + 1,
    updatedAt: now
  };
}

function sectionToNodes(section: ResumeDraftSection): RichTextNode[] {
  const nodes: RichTextNode[] = [headingNode(section.title, 2)];

  if (section.content) {
    nodes.push(paragraphNode(section.content));
  }

  const bullets = section.bullets?.length ? section.bullets : section.tags;
  if (bullets?.length) {
    nodes.push(listNode(bullets));
  }

  for (const item of section.items ?? []) {
    const label = [item.title, item.subtitle].filter(Boolean).join(' · ');
    if (label) {
      nodes.push(headingNode(label, 3));
    }
    if (item.text) {
      nodes.push(paragraphNode(item.text));
    }
    if (item.bullets?.length) {
      nodes.push(listNode(item.bullets));
    }
    if (item.tags?.length) {
      nodes.push(listNode(item.tags));
    }
  }

  return nodes;
}

function nodesToSections(nodes: RichTextNode[]): ResumeDraftSection[] {
  const sections: ResumeDraftSection[] = [];
  let current: ResumeDraftSection | null = null;

  for (const node of nodes) {
    if (node.type === 'heading' && Number(node.attrs?.level) === 2) {
      if (current) {
        sections.push(current);
      }
      current = {
        title: nodeText(node) || '未命名栏目',
        kind: 'paragraph'
      };
      continue;
    }

    if (!current) {
      continue;
    }

    if (node.type === 'paragraph') {
      const text = nodeText(node);
      if (text) {
        current.content = current.content ? `${current.content}\n${text}` : text;
      }
      continue;
    }

    if (node.type === 'bulletList' || node.type === 'orderedList') {
      const bullets = (node.content ?? []).map(nodeText).filter(Boolean);
      if (bullets.length) {
        current.kind = 'list';
        current.bullets = [...(current.bullets ?? []), ...bullets];
      }
    }
  }

  if (current) {
    sections.push(current);
  }

  return sections.filter((section) => Boolean(section.content || section.bullets?.length));
}

function createLegacySections(draft: ResumeDraft): ResumeDraftSection[] {
  const sections: ResumeDraftSection[] = [];
  if (draft.summary) {
    sections.push({ title: '个人总结', kind: 'paragraph', content: draft.summary });
  }
  if (draft.skillGroups.length) {
    sections.push({
      title: '专业技能',
      kind: 'list',
      bullets: draft.skillGroups.flatMap((group) => group.items)
    });
  }
  if (draft.workExperiences.length) {
    sections.push({
      title: '工作经历',
      kind: 'experience',
      items: draft.workExperiences.map((item) => ({ ...item }))
    });
  }
  if (draft.projectExperiences.length) {
    sections.push({
      title: '项目经历',
      kind: 'experience',
      items: draft.projectExperiences.map((item) => ({ ...item }))
    });
  }
  if (draft.educationExperiences.length) {
    sections.push({ title: '教育背景', kind: 'list', bullets: draft.educationExperiences });
  }
  return sections;
}

function headingNode(text: string, level: number): RichTextNode {
  return { type: 'heading', attrs: { level }, content: [{ type: 'text', text }] };
}

function paragraphNode(text: string): RichTextNode {
  return { type: 'paragraph', content: [{ type: 'text', text }] };
}

function listNode(items: string[]): RichTextNode {
  return {
    type: 'bulletList',
    content: items.map((text) => ({
      type: 'listItem',
      content: [paragraphNode(text)]
    }))
  };
}

function nodeText(node: RichTextNode): string {
  if (node.text) {
    return node.text;
  }
  return (node.content ?? []).map(nodeText).join('').trim();
}
