import type { ProfileData } from '../types.js';

export const PROFILE: ProfileData = {
  name: 'Akshit',
  handle: 'akshit',
  githubUsername: 'Build-with-Akshit',
  role: 'cat /dev/urandom | akshit --strip-friction > working-tools',
  college: 'B.Tech CSE @ MSIT',
  status: '● delhi, in │ msit-cse │ tty: @zen-folio/akshit',
  specs: [
    ['Title', "Builder of Things That Don't Exist Yet"],
    ['College', 'B.Tech CSE @ MSIT'],
    ['Location', 'Delhi, IN'],
    ['Focus', 'AI & System-Level Architecture'],
    ['GitHub', 'github.com/Build-with-Akshit'],
    ['LeetCode', 'leetcode.com/u/Build-with-Akshit'],
    ['Email', 'akshit9359@gmail.com'],
    ['LinkedIn', 'linkedin.com/in/हृद्य-रवींदे'],
  ],
  links: {
    github: 'https://github.com/Build-with-Akshit',
    linkedin: 'https://www.linkedin.com/in/हृद्य-रवींदे',
    email: 'akshit9359@gmail.com',
    leetcode: 'https://leetcode.com/u/Build-with-Akshit/',
    certificates: 'https://drive.google.com/drive/folders/1G6dwgmZEeh0jpFoN99vHaHVDwFJ-jJ9J',
  },
  skills: [
    {
      category: 'CORE LANGUAGES',
      items: [
        { name: 'JavaScript', tag: 'SHIPPED', context: 'DropThing, Profile APIs, IP Counter' },
        { name: 'HTML / CSS', tag: 'SHIPPED', context: 'DropThing UI, SVG Dashboards' },
        { name: 'SQL', tag: 'SHIPPED', context: 'DropThing SQLite Queries' },
      ],
    },
    {
      category: 'FRAMEWORKS & RUNTIME',
      items: [
        { name: 'React 19', tag: 'SHIPPED', context: 'DropThing Frontend' },
        { name: 'Express.js', tag: 'SHIPPED', context: 'DropThing REST API' },
        { name: 'Node.js', tag: 'SHIPPED', context: 'DropThing Backend & Serverless' },
        { name: 'Vite', tag: 'SHIPPED', context: 'DropThing Build Pipeline' },
      ],
    },
    {
      category: 'INFRA & DATA',
      items: [
        { name: 'Vercel', tag: 'SHIPPED', context: 'DropThing, Profile & IP APIs' },
        { name: 'Supabase S3', tag: 'SHIPPED', context: 'DropThing Object Storage' },
        { name: 'Upstash Redis', tag: 'SHIPPED', context: 'IP Map Counter Store' },
        { name: 'SQLite', tag: 'SHIPPED', context: 'DropThing Locker DB' },
        { name: 'GitHub Actions', tag: 'SHIPPED', context: 'DropThing Cleanup Cron' },
      ],
    },
    {
      category: 'APIS & ARCHITECTURE',
      items: [
        { name: 'Serverless APIs', tag: 'SHIPPED', context: 'Dynamic SVG & Analytics' },
      ],
    },
  ],
  projects: [
    {
      id: 'dropthing',
      name: 'DropThing',
      tagline: 'Instant PIN-Based Cloud File & Text Bridge',
      description:
        'Transfer text, links, photos, videos, and files between phone and shared PC with a 4-digit PIN. Zero login required, zero traces left behind.',
      highlights: [
        '4-digit PIN temporary lockers with 24h auto-deletion',
        'Permanent cloud drive with custom vanity PINs (account mode)',
        'In-browser PDF viewer, code reader, and media lightbox',
        'QR code sharing, drag-and-drop upload, 5s auto-sync',
      ],
      stack: ['React 19', 'Vite', 'Express.js', 'SQLite', 'Supabase S3'],
      repoUrl: 'https://github.com/Build-with-Akshit/DropThing',
      liveUrl: 'https://dropthing.cv',
      languages: [
        { name: 'JavaScript', percent: 85 },
        { name: 'CSS', percent: 14 },
        { name: 'HTML', percent: 1 },
      ],
    },
    {
      id: 'profile-apis',
      name: 'GitHub Profile APIs',
      tagline: 'Self-Hosted SVG Card APIs for Developer READMEs',
      description:
        'Custom serverless API suite powering live GitHub profile stats, contribution snake animations, language cards, and LeetCode metrics.',
      highlights: [
        'Custom GitHub stats card (/api) & top languages (/api/top-langs)',
        'Snake contribution graph SVG generator (/api/snake)',
        'LeetCode stats SVG card (/api/leetcode)',
        'Embeddable in any developer README or markdown page',
      ],
      stack: ['JavaScript', 'Vercel', 'Serverless', 'SVG'],
      repoUrl: 'https://github.com/Build-with-Akshit/Build-with-Akshit',
      liveUrl: 'https://build-with-akshit-beta.vercel.app',
      languages: [
        { name: 'JavaScript', percent: 99 },
        { name: 'HTML', percent: 1 },
      ],
    },
    {
      id: 'ip-map-counter',
      name: 'IP Map Counter',
      tagline: 'Real-Time Visitor Location Map & Analytics SVG',
      description:
        'Serverless visitor analytics and world map dashboard built for GitHub READMEs, portfolios, and websites with live SVG and JSON endpoints.',
      highlights: [
        'World map country visualization and top cities tracking',
        'GitHub-style contribution heatmap and daily streak records',
        'Embeddable SVG dashboard (/api/dashboard), badge, and pixel',
        'Raw JSON endpoint (/api/data) for custom integrations',
      ],
      stack: ['JavaScript', 'Vercel', 'Upstash Redis', 'SVG'],
      repoUrl: 'https://github.com/Build-with-Akshit/ip-map-counter',
      liveUrl: 'https://ip-map-counter.vercel.app',
      languages: [
        { name: 'JavaScript', percent: 67 },
        { name: 'HTML', percent: 33 },
      ],
    },
  ],
  achievements: [
    {
      title: 'Startupathon & Ideathon — Finalist',
      date: '17 Oct 2026',
      url: 'https://drive.google.com/file/d/1-ErjhlloEZtQI99AXAqOPtEPSPU2DQIe/',
    },
    {
      title: 'Artificial General Intelligence',
      date: '2 Jul 2026',
      url: 'https://drive.google.com/file/d/1O16RXqKavu5VPL70JfJWppnercf7tiWm/view?usp=drive_link',
    },
    {
      title: 'IP Addressing & Subnetting',
      date: '5 Jun 2026',
      url: 'https://drive.google.com/file/d/11-rywq4ZxstaTyXCvQZEvTdG9JMpaWsk/view?usp=drive_link',
    },
    {
      title: 'How Websites Work',
      date: '13 Mar 2026',
      url: 'https://drive.google.com/file/d/1AvWLM0ISJfRK8py57Q_2KEj243wW0dM8/view?usp=drive_link',
    },
    {
      title: 'Google Cloud Study Jams 2025',
      date: '2025',
      url: 'https://drive.google.com/file/d/163slvvJ1e09CI0ino5K7uIZYHYFkonDV/view?usp=drive_link',
    },
    {
      title: 'Soldering Appreciation Certificate',
      date: '18 Sep 2025',
      url: 'https://drive.google.com/file/d/1mhbOqmkY2TGQjRpvyKcagaK9SC6doJtV/view?usp=drive_link',
    },
    {
      title: 'Snapchat Lens Studio Workshop — Completion',
      date: 'Mar 2026',
      url: 'https://drive.google.com/file/d/1KR2ZsEB3mbEITuGYl_JXOZwEWNSHgzKs/view?usp=drive_link',
    },
    {
      title: 'ISTE Member Certificate',
      date: '18 Nov 2025 – 18 Nov 2029',
      url: 'https://drive.google.com/file/d/1iWkD5aRg6LavU9Dd8aC41D5DRPb0PjI3/view?usp=drive_link',
    },
    {
      title: 'Unlox Certificate',
      date: '',
      url: 'https://drive.google.com/file/d/1Jve99KAp4zP7sEpqCg3LrZM5BTkSc0At/',
    },
    {
      title: 'Kaggle Certificate',
      date: '',
      url: 'https://drive.google.com/file/d/1S2qIrs27JEwAtZCTs8tw-qspKHFF6Wnf/view?usp=drive_link',
    },
  ],
};
