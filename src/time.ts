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

  if (!includeSeconds) {
    return dateParts.join(' ');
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
