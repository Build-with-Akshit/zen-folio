const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Format duration since account creation using calendar UTC units.
 * Returns null if timestamp is missing, invalid, or in the future.
 */
export function formatGitHubUptime(
  createdAtIso: string | undefined,
  nowMs = Date.now(),
  includeTime = true,
  includeSeconds = true
): string | null {
  if (!createdAtIso) return null;
  const createdMs = Date.parse(createdAtIso);
  if (Number.isNaN(createdMs) || createdMs > nowMs) return null;

  const start = new Date(createdMs);
  const now = new Date(nowMs);

  let years = now.getUTCFullYear() - start.getUTCFullYear();
  let months = now.getUTCMonth() - start.getUTCMonth();
  let days = now.getUTCDate() - start.getUTCDate();
  let hours = now.getUTCHours() - start.getUTCHours();
  let mins = now.getUTCMinutes() - start.getUTCMinutes();
  let secs = now.getUTCSeconds() - start.getUTCSeconds();

  if (secs < 0) {
    secs += 60;
    mins -= 1;
  }
  if (mins < 0) {
    mins += 60;
    hours -= 1;
  }
  if (hours < 0) {
    hours += 24;
    days -= 1;
  }
  if (days < 0) {
    const daysInPrevMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)
    ).getUTCDate();
    days += daysInPrevMonth;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const dateParts: string[] = [];
  if (years > 0) dateParts.push(`${years}y`);
  if (months > 0 || years > 0) dateParts.push(`${months}m`);
  dateParts.push(`${days}d`);

  if (!includeTime) {
    return dateParts.join(' ');
  }

  if (!includeSeconds) {
    return `${dateParts.join(' ')} ${hours}h ${String(mins).padStart(2, '0')}m`;
  }

  const hh = String(hours).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return `${dateParts.join(' ')} ${hh}:${mm}:${ss}`;
}

/**
 * Format an ISO timestamp relative to referenceNow ("2d", "3h ago", etc.).
 */
export function formatRelativeTime(
  targetIso: string | undefined,
  referenceNow: string | number = Date.now(),
  compact = false
): string {
  if (!targetIso) return '';
  const targetMs = Date.parse(targetIso);
  const refMs = typeof referenceNow === 'number' ? referenceNow : Date.parse(referenceNow);
  if (Number.isNaN(targetMs) || Number.isNaN(refMs)) return '';

  const diffSec = Math.max(0, Math.floor((refMs - targetMs) / 1000));
  if (diffSec < 60) return compact ? 'now' : 'just now';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return compact ? `${diffMin}m` : `${diffMin}m ago`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return compact ? `${diffHours}h` : `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return compact ? `${diffDays}d` : `${diffDays}d ago`;

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return compact ? `${diffMonths}mo` : `${diffMonths}mo ago`;

  const diffYears = Math.floor(diffDays / 365);
  return compact ? `${diffYears}y` : `${diffYears}y ago`;
}

/**
 * Format a calendar day cell (firstDay YYYY-MM-DD + day offset 0..6) as "Nov 24".
 */
export function formatCalendarDayLabel(firstDayIso: string, dayIdx: number): string {
  const startMs = Date.parse(`${firstDayIso}T00:00:00Z`);
  if (Number.isNaN(startMs)) return '';
  const d = new Date(startMs + dayIdx * 86_400_000);
  const mon = MONTH_NAMES[d.getUTCMonth()] ?? 'Jan';
  return `${mon} ${d.getUTCDate()}`;
}

export function getMonthShortName(dateIso: string): string {
  const ms = Date.parse(`${dateIso}T00:00:00Z`);
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms);
  return MONTH_NAMES[d.getUTCMonth()] ?? '';
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

/**
 * Parse human milestone date strings ("17 Oct 2026", "Mar 2026", "2025",
 * "18 Nov 2025 – 18 Nov 2029") into UTC ms (using start/issue date for ranges)
 * for descending chronological sorting.
 */
function parseAchievementDateMs(rawDate: string | undefined): number {
  if (!rawDate) return 0;
  const startPart = rawDate.split(/[–—]|(?:\s+-\s+)/)[0]?.trim() ?? '';
  if (!startPart) return 0;

  // DD Mon YYYY (e.g. "17 Oct 2026")
  const dmy = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/.exec(startPart);
  if (dmy) {
    const mon = MONTH_INDEX[dmy[2]!.slice(0, 3).toLowerCase()];
    if (mon !== undefined) {
      return Date.UTC(Number(dmy[3]), mon, Number(dmy[1]));
    }
  }

  // Mon DD, YYYY (e.g. "Oct 17, 2026")
  const mdy = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/.exec(startPart);
  if (mdy) {
    const mon = MONTH_INDEX[mdy[1]!.slice(0, 3).toLowerCase()];
    if (mon !== undefined) {
      return Date.UTC(Number(mdy[3]), mon, Number(mdy[2]));
    }
  }

  // Mon YYYY (e.g. "Mar 2026")
  const my = /^([A-Za-z]{3,9})\s+(\d{4})$/.exec(startPart);
  if (my) {
    const mon = MONTH_INDEX[my[1]!.slice(0, 3).toLowerCase()];
    if (mon !== undefined) {
      return Date.UTC(Number(my[2]), mon, 1);
    }
  }

  // YYYY (e.g. "2025")
  const yr = /^(\d{4})$/.exec(startPart);
  if (yr) {
    return Date.UTC(Number(yr[1]), 0, 1);
  }

  const parsed = Date.parse(startPart);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function sortAchievementsByDateDesc<T extends { date?: string }>(items: readonly T[]): T[] {
  return items
    .map((item, idx) => ({ item, idx, ts: parseAchievementDateMs(item.date) }))
    .sort((a, b) => (b.ts !== a.ts ? b.ts - a.ts : a.idx - b.idx))
    .map((entry) => entry.item);
}
