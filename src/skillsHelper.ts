import { sanitizeText } from './remote.js';
import { displayWidth, padEndDisplay, wrapTextLines } from './textWrap.js';
import type { ProfileData, Project, SkillItem, SkillTag } from './types.js';

export interface IndexedSkill {
  index: number;
  groupIndex: number;
  itemIndex: number;
  category: string;
  name: string;
  tag: SkillTag;
  context: string;
  relatedProjects: Project[];
}

export interface LsmodRow {
  key: string;
  kind: 'group' | 'skill-head' | 'skill-cont';
  skillIndex?: number;
  text: string;
  nameCol?: string;
}

function normalizeMatchToken(value: string): string[] {
  return sanitizeText(value)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 2);
}

export function matchRelatedProjects(skill: SkillItem, projects: Project[]): Project[] {
  const ctxLower = sanitizeText(skill.context).toLowerCase();
  const nameLower = sanitizeText(skill.name).toLowerCase();
  const nameTokens = new Set(normalizeMatchToken(nameLower));

  const matched: Project[] = [];
  for (const project of projects) {
    const idLower = project.id.toLowerCase();
    const projNameLower = project.name.toLowerCase();
    const stackLower = project.stack.map((s) => s.toLowerCase());
    const langLower = (project.languages ?? []).map((l) => l.name.toLowerCase());

    let hits = false;

    if (ctxLower.includes(idLower) || ctxLower.includes(projNameLower)) {
      hits = true;
    }

    if (!hits && idLower === 'dropthing' && ctxLower.includes('dropthing')) {
      hits = true;
    }
    if (
      !hits &&
      idLower === 'profile-apis' &&
      (ctxLower.includes('profile') || ctxLower.includes('svg'))
    ) {
      hits = true;
    }
    if (
      !hits &&
      idLower === 'ip-map-counter' &&
      (ctxLower.includes('ip counter') ||
        ctxLower.includes('ip api') ||
        ctxLower.includes('ip map') ||
        ctxLower.includes('analytics'))
    ) {
      hits = true;
    }

    if (!hits) {
      for (const entry of [...stackLower, ...langLower]) {
        if (nameLower === entry || nameTokens.has(entry)) {
          hits = true;
          break;
        }
      }
    }

    if (hits) {
      matched.push(project);
    }
  }

  return matched;
}

export function buildIndexedSkills(profile: ProfileData): {
  entries: IndexedSkill[];
  groups: { category: string; items: IndexedSkill[] }[];
} {
  const entries: IndexedSkill[] = [];
  const groups: { category: string; items: IndexedSkill[] }[] = [];

  profile.skills.forEach((group, groupIndex) => {
    const category = sanitizeText(group.category) || 'SKILLS';
    const items: IndexedSkill[] = [];

    group.items.forEach((item, itemIndex) => {
      const indexed: IndexedSkill = {
        index: entries.length,
        groupIndex,
        itemIndex,
        category,
        name: sanitizeText(item.name) || 'Skill',
        tag: item.tag,
        context: sanitizeText(item.context),
        relatedProjects: matchRelatedProjects(item, profile.projects),
      };
      entries.push(indexed);
      items.push(indexed);
    });

    groups.push({ category, items });
  });

  return { entries, groups };
}

export function computeNameColWidth(entries: IndexedSkill[], maxAllowed: number): number {
  const widest = entries.reduce((max, e) => Math.max(max, displayWidth(e.name)), 8);
  return Math.min(maxAllowed, Math.max(10, widest + 1));
}

export function buildLsmodRows(
  groups: { category: string; items: IndexedSkill[] }[],
  viewportWidth: number,
  nameColWidth: number
): LsmodRow[] {
  const rows: LsmodRow[] = [];
  const rowWidth = Math.max(24, viewportWidth - 1);
  // Row head format: "▶ ● " (4) + padded skill name + "  " (2) + context
  const prefixWidth = 4 + nameColWidth + 2;
  const firstContextWidth = Math.max(12, rowWidth - prefixWidth);
  const contIndent = ' '.repeat(Math.min(prefixWidth, Math.max(6, Math.floor(rowWidth / 3))));
  const contContextWidth = Math.max(12, rowWidth - contIndent.length);

  groups.forEach((group, gIdx) => {
    rows.push({
      key: `grp-${gIdx}-${group.category}`,
      kind: 'group',
      text: `▸ ${group.category}`,
    });

    for (const skill of group.items) {
      const wrapped = wrapTextLines(
        skill.context || 'No context listed',
        firstContextWidth,
        contContextWidth
      );
      const nameCol = padEndDisplay(skill.name, nameColWidth);

      rows.push({
        key: `sk-${skill.index}-0`,
        kind: 'skill-head',
        skillIndex: skill.index,
        nameCol,
        text: wrapped[0] ?? '',
      });

      for (let i = 1; i < wrapped.length; i++) {
        rows.push({
          key: `sk-${skill.index}-${i}`,
          kind: 'skill-cont',
          skillIndex: skill.index,
          text: contIndent + wrapped[i]!,
        });
      }
    }
  });

  return rows;
}
