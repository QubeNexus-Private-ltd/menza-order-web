const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Parses a backend timestamp safely as UTC when the ISO string omits a timezone suffix
 * (e.g. SQL Server / ASP.NET `datetime2` serialized as "2026-12-24T17:50:00").
 */
export function parseUtcDate(value?: string | number | Date | null): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const raw = String(value).trim();
  if (!raw) return null;

  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
  const normalized = !hasTimezone && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(raw)
    ? `${raw.replace(' ', 'T')}Z`
    : raw;

  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formats a timestamp in Indian Standard Time (IST, Asia/Kolkata).
 */
export function formatIstDateTime(
  value?: string | number | Date | null,
  fallback = 'Just now'
): string {
  const date = parseUtcDate(value);
  if (!date) return fallback;

  return `${date.toLocaleString('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })} IST`;
}
