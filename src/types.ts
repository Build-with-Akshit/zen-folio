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
  navActive: string;
  navBg: string;
}

export type SkillTag = 'SHIPPED';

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
  detail?: string;
  url?: string;
}

export interface PortfolioLinks {
  github: string;
  linkedin: string;
  email: string;
  leetcode?: string;
  certificates?: string;
}

export type RemoteDataSource = 'raw' | 'mirror';

export type HostDiagStatus =
  | 'pending'
  | 'ok'
  | 'timeout'
  | 'http-error'
  | 'invalid'
  | 'error'
  | 'aborted'
  | 'skipped';

export interface HostAttemptDiag {
  status: HostDiagStatus;
  ms?: number;
  httpStatus?: number;
}

export interface EndpointDiag {
  raw: HostAttemptDiag;
  mirror: HostAttemptDiag;
  chosen: RemoteDataSource | 'none';
  updatedAt?: string;
  checkedAt?: string;
}

export interface RemoteFetchDiagnostics {
  profile: EndpointDiag | null;
  stats: EndpointDiag | null;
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
  updatedAt?: string;
}

export interface RemotePortfolioPayload {
  schemaVersion: number;
  updatedAt?: string;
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
  noAnim: boolean;
  noMouse: boolean;
  noGlow: boolean;
}

export interface GitHubRepoSummary {
  name: string;
  stars: number;
  language: string | null;
  pushedAt?: string;
}

export interface GitHubCalendarWeek {
  firstDay: string;
  days: [number, number, number, number, number, number, number];
}

export interface GitHubCalendar {
  totalContributions: number;
  weeks: GitHubCalendarWeek[];
}

export interface GitHubStatsSnapshot {
  schemaVersion: number;
  username: string;
  updatedAt: string;
  createdAt?: string;
  publicRepos: number;
  followers: number;
  following: number;
  repos: GitHubRepoSummary[];
  calendar?: GitHubCalendar;
}

export interface GitHubStatsSnapshotV2 extends GitHubStatsSnapshot {
  schemaVersion: 2;
}
