const LICENCE_TIME_ZONE = "Asia/Kolkata";

function datePartsInClinicTimeZone(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: LICENCE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(value);
  const get = (type: string) => Number(parts.find(part => part.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

function clinicCalendarDayNumber(value: Date) {
  const { year, month, day } = datePartsInClinicTimeZone(value);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

export function formatLicenceDate(value: string | null, emptyLabel: string) {
  if (!value) return emptyLabel;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: LICENCE_TIME_ZONE
  }).format(date);
}

export function getLicenceTiming(expiresAt: string | null, now = new Date(), startsAt: string | null = null) {
  if (startsAt) {
    const start = new Date(startsAt);
    if (!Number.isFinite(start.getTime())) {
      return { isExpired: false, invalidExpiry: false, invalidStart: true, daysRemaining: null as number | null, daysUntilStart: null as number | null };
    }
    if (start.getTime() > now.getTime()) {
      return {
        isExpired: false,
        invalidExpiry: false,
        invalidStart: false,
        daysRemaining: null as number | null,
        daysUntilStart: Math.max(0, clinicCalendarDayNumber(start) - clinicCalendarDayNumber(now))
      };
    }
  }

  if (!expiresAt) {
    return { isExpired: false, invalidExpiry: false, invalidStart: false, daysRemaining: null as number | null, daysUntilStart: null as number | null };
  }

  const expiry = new Date(expiresAt);
  const expiryTime = expiry.getTime();
  if (!Number.isFinite(expiryTime)) {
    return { isExpired: false, invalidExpiry: true, invalidStart: false, daysRemaining: null as number | null, daysUntilStart: null as number | null };
  }
  if (expiryTime <= now.getTime()) {
    return { isExpired: true, invalidExpiry: false, invalidStart: false, daysRemaining: null as number | null, daysUntilStart: null as number | null };
  }

  // Count calendar dates in the same timezone used to display the start/end dates.
  // This avoids fractional-day and time-of-day rounding errors from milliseconds / 24h.
  const daysRemaining = Math.max(0, clinicCalendarDayNumber(expiry) - clinicCalendarDayNumber(now));
  return { isExpired: false, invalidExpiry: false, invalidStart: false, daysRemaining, daysUntilStart: null as number | null };
}
