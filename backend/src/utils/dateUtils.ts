import moment from 'moment-timezone';

// Set default timezone
const DEFAULT_TIMEZONE = 'UTC';

// Format a date to a specific format and timezone
export const formatDate = (
  date: Date | string | number,
  format: string = 'YYYY-MM-DD HH:mm:ss',
  timezone: string = DEFAULT_TIMEZONE
): string => {
  return moment(date).tz(timezone).format(format);
};

// Get current timestamp in ISO format
export const getCurrentTimestamp = (timezone: string = DEFAULT_TIMEZONE): string => {
  return moment().tz(timezone).toISOString();
};

// Convert date to UTC
export const toUTC = (date: Date | string | number): Date => {
  return moment(date).utc().toDate();
};

// Get start of day in a specific timezone
export const startOfDay = (date: Date | string | number, timezone: string = DEFAULT_TIMEZONE): Date => {
  return moment(date).tz(timezone).startOf('day').toDate();
};

// Get end of day in a specific timezone
export const endOfDay = (date: Date | string | number, timezone: string = DEFAULT_TIMEZONE): Date => {
  return moment(date).tz(timezone).endOf('day').toDate();
};

// Add time to a date
export const addTime = (
  date: Date | string | number,
  amount: number,
  unit: moment.unitOfTime.DurationConstructor,
  timezone: string = DEFAULT_TIMEZONE
): Date => {
  return moment(date).tz(timezone).add(amount, unit).toDate();
};

// Subtract time from a date
export const subtractTime = (
  date: Date | string | number,
  amount: number,
  unit: moment.unitOfTime.DurationConstructor,
  timezone: string = DEFAULT_TIMEZONE
): Date => {
  return moment(date).tz(timezone).subtract(amount, unit).toDate();
};

// Get difference between two dates in specified unit
export const getDateDiff = (
  date1: Date | string | number,
  date2: Date | string | number,
  unit: moment.unitOfTime.Diff = 'milliseconds'
): number => {
  return moment(date1).diff(moment(date2), unit);
};

// Check if a date is between two other dates
export const isDateBetween = (
  date: Date | string | number,
  startDate: Date | string | number,
  endDate: Date | string | number,
  unit: moment.unitOfTime.Diff = 'milliseconds',
  inclusive: boolean = true
): boolean => {
  const mDate = moment(date);
  const mStart = moment(startDate);
  const mEnd = moment(endDate);
  
  return inclusive
    ? mDate.isBetween(mStart, mEnd, unit, '[]')
    : mDate.isBetween(mStart, mEnd, unit, '()');
};

// Convert a date to a human-readable format (e.g., "2 hours ago")
export const toRelativeTime = (
  date: Date | string | number,
  timezone: string = DEFAULT_TIMEZONE,
  withoutSuffix: boolean = false
): string => {
  return moment(date).tz(timezone).fromNow(withoutSuffix);
};

// Format a duration in milliseconds to a human-readable format (e.g., "2 hours, 30 minutes")
export const formatDuration = (ms: number, includeMs: boolean = false): string => {
  const duration = moment.duration(ms);
  const parts: string[] = [];
  
  const days = Math.floor(duration.asDays());
  const hours = duration.hours();
  const minutes = duration.minutes();
  const seconds = duration.seconds();
  const milliseconds = duration.milliseconds();
  
  if (days > 0) parts.push(`${days} day${days > 1 ? 's' : ''}`);
  if (hours > 0) parts.push(`${hours} hour${hours > 1 ? 's' : ''}`);
  if (minutes > 0) parts.push(`${minutes} minute${minutes > 1 ? 's' : ''}`);
  if (seconds > 0) parts.push(`${seconds} second${seconds > 1 ? 's' : ''}`);
  if (includeMs && milliseconds > 0) parts.push(`${milliseconds} ms`);
  
  return parts.length > 0 ? parts.join(', ') : '0 seconds';
};

// Get all timezones with their offsets
export const getTimezones = (): Array<{ name: string; offset: string; label: string }> => {
  return moment.tz.names().map((name) => {
    const offset = moment.tz(name).format('Z');
    return {
      name,
      offset,
      label: `(GMT${offset}) ${name.replace(/_/g, ' ')}`,
    };
  }).sort((a, b) => {
    // Sort by offset
    if (a.offset < b.offset) return -1;
    if (a.offset > b.offset) return 1;
    return 0;
  });
};

// Check if a string is a valid date
export const isValidDate = (date: any): boolean => {
  return moment(date, moment.ISO_8601, true).isValid();
};

// Parse a date string with a specific format
export const parseDate = (
  dateString: string,
  format: string = 'YYYY-MM-DD',
  timezone: string = DEFAULT_TIMEZONE
): Date | null => {
  const m = moment.tz(dateString, format, timezone);
  return m.isValid() ? m.toDate() : null;
};

// Get the start of the week for a given date
export const startOfWeek = (
  date: Date | string | number,
  timezone: string = DEFAULT_TIMEZONE,
  weekStartsOn: number = 1 // 0 = Sunday, 1 = Monday, etc.
): Date => {
  return moment(date).tz(timezone).startOf('isoWeek').toDate();
};

// Get the end of the week for a given date
export const endOfWeek = (
  date: Date | string | number,
  timezone: string = DEFAULT_TIMEZONE,
  weekStartsOn: number = 1 // 0 = Sunday, 1 = Monday, etc.
): Date => {
  return moment(date).tz(timezone).endOf('isoWeek').toDate();
};

// Get the start of the month for a given date
export const startOfMonth = (date: Date | string | number, timezone: string = DEFAULT_TIMEZONE): Date => {
  return moment(date).tz(timezone).startOf('month').toDate();
};

// Get the end of the month for a given date
export const endOfMonth = (date: Date | string | number, timezone: string = DEFAULT_TIMEZONE): Date => {
  return moment(date).tz(timezone).endOf('month').toDate();
};

// Get the start of the year for a given date
export const startOfYear = (date: Date | string | number, timezone: string = DEFAULT_TIMEZONE): Date => {
  return moment(date).tz(timezone).startOf('year').toDate();
};

// Get the end of the year for a given date
export const endOfYear = (date: Date | string | number, timezone: string = DEFAULT_TIMEZONE): Date => {
  return moment(date).tz(timezone).endOf('year').toDate();
};

// Get the quarter for a given date
export const getQuarter = (date: Date | string | number, timezone: string = DEFAULT_TIMEZONE): number => {
  return moment(date).tz(timezone).quarter();
};

// Get the start of the quarter for a given date
export const startOfQuarter = (date: Date | string | number, timezone: string = DEFAULT_TIMEZONE): Date => {
  return moment(date).tz(timezone).startOf('quarter').toDate();
};

// Get the end of the quarter for a given date
export const endOfQuarter = (date: Date | string | number, timezone: string = DEFAULT_TIMEZONE): Date => {
  return moment(date).tz(timezone).endOf('quarter').toDate();
};
