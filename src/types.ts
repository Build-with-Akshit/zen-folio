export type ThemeId = 'cyber-zen' | 'matrix' | 'breach';

export interface Theme {
  id: ThemeId;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  muted: string;
  success: string;
  danger: string;
  border: string;
  text: string;
}

export type SkillTag = 'PRIMARY' | 'SHIPPED' | 'ACTIVE' | 'LEARNING' | 'FAMILIAR';

export interface SkillItem {
  name: string;
  tag: SkillTag;
  context: string;
}

export interface SkillGroup {
  category: string;
  items: SkillItem[];
}

export interface Project {
  id: string;
  name: string;
  tagline: string;
  description: string;
  highlights: string[];
  stack: string[];
  repoUrl: string;
  liveUrl?: string;
  languages?: Array<{ name: string; percent: number }>;
}

export interface Achievement {
  title: string;
  date: string;
  type: string;
  detail?: string;
}

export interface PortfolioLinks {
  github: string;
  linkedin: string;
  email: string;
  leetcode?: string;
}

export interface ProfileData {
  name: string;
  handle: string;
  githubUsername: string;
  role: string;
  college: string;
  status: string;
  specs: Array<[string, string]>;
  links: PortfolioLinks;
  skills: SkillGroup[];
  projects: Project[];
  achievements: Achievement[];
}

export interface RemotePortfolioPayload {
  schemaVersion: number;
  profile?: {
    role?: string;
    college?: string;
    status?: string;
    specs?: Array<[string, string]>;
  };
  links?: Partial<PortfolioLinks>;
  skills?: SkillGroup[];
  projects?: Project[];
  achievements?: Achievement[];
}

export interface CliOptions {
  theme: ThemeId;
  skipBoot: boolean;
}
